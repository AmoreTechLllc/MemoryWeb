//! Paper's MLS client (RFC 9420) for "MLS in ActivityPub" (swicg.github.io/activitypub-e2ee).
//!
//! One `Engine` is one MLS client: one app on one device. Its credential names the person's actor URI, which is
//! how the spec identifies people; each client has its own signing keys. All key material lives in an in-memory
//! store that `snapshot()` returns whole, so the app encrypts it with a device key and keeps it in IndexedDB.
//! Nothing here touches the network or the disk: the app passes MLS messages in and out as base64.
//!
//! Cipher suites: the RFC 9420 mandatory suite (X25519, AES-128-GCM, Ed25519) and the P-256 suite in the spec's
//! example. A group uses one suite; KeyPackages are published for both.

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use openmls::prelude::*;
use openmls_basic_credential::SignatureKeyPair;
use openmls_memory_storage::MemoryStorage;
use openmls_rust_crypto::RustCrypto;
use openmls_traits::OpenMlsProvider;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use openmls::prelude::tls_codec::{Deserialize as _, Serialize as _};
use openmls_traits::storage::StorageProvider as _;
use wasm_bindgen::prelude::*;

/// The suites this client speaks, in the order it prefers them.
pub const SUITES: [Ciphersuite; 2] = [
    Ciphersuite::MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519,
    Ciphersuite::MLS_128_DHKEMP256_AES128GCM_SHA256_P256,
];

const SNAPSHOT_VERSION: u8 = 1;
/// Upper bounds that keep a hostile input from costing much before it is rejected.
const MAX_MESSAGE_BYTES: usize = 1 << 20;
const MAX_IDENTITY_BYTES: usize = 2048;
const MAX_ADD_AT_ONCE: usize = 256;

pub type EResult<T> = Result<T, String>;

fn err<E: std::fmt::Display>(what: &str) -> impl FnOnce(E) -> String + '_ {
    move |e| format!("{what}: {e}")
}

/// The registry name of a suite, as the spec's `ciphersuite` property spells it.
pub fn suite_name(cs: Ciphersuite) -> &'static str {
    match cs {
        Ciphersuite::MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519 => "MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519",
        Ciphersuite::MLS_128_DHKEMP256_AES128GCM_SHA256_P256 => "MLS_128_DHKEMP256_AES128GCM_SHA256_P256",
        _ => "unsupported",
    }
}

pub fn suite_from_name(name: &str) -> EResult<Ciphersuite> {
    SUITES
        .iter()
        .copied()
        .find(|cs| suite_name(*cs) == name)
        .ok_or_else(|| format!("unsupported ciphersuite {name}"))
}

#[derive(Default, Debug)]
struct Provider {
    crypto: RustCrypto,
    storage: MemoryStorage,
}

impl OpenMlsProvider for Provider {
    type CryptoProvider = RustCrypto;
    type RandProvider = RustCrypto;
    type StorageProvider = MemoryStorage;

    fn storage(&self) -> &Self::StorageProvider {
        &self.storage
    }
    fn crypto(&self) -> &Self::CryptoProvider {
        &self.crypto
    }
    fn rand(&self) -> &Self::RandProvider {
        &self.crypto
    }
}

#[derive(Serialize, Deserialize)]
struct SignerRef {
    scheme: u16,
    public: String,
}

#[derive(Serialize, Deserialize)]
struct Snapshot {
    v: u8,
    identity: String,
    signers: Vec<SignerRef>,
    values: Vec<(String, String)>,
}

fn b64d(s: &str, what: &str) -> EResult<Vec<u8>> {
    let bytes = B64.decode(s.trim()).map_err(err(what))?;
    if bytes.is_empty() || bytes.len() > MAX_MESSAGE_BYTES {
        return Err(format!("{what}: empty or too large"));
    }
    Ok(bytes)
}

fn mls_out_b64(m: &MlsMessageOut) -> EResult<String> {
    Ok(B64.encode(m.tls_serialize_detached().map_err(err("serialize"))?))
}

fn identity_of(credential: &Credential) -> Option<String> {
    let basic = BasicCredential::try_from(credential.clone()).ok()?;
    String::from_utf8(basic.identity().to_vec()).ok()
}

fn group_id_b64(id: &GroupId) -> String {
    B64.encode(id.as_slice())
}

fn check_identity(identity: &str) -> EResult<()> {
    if identity.is_empty() || identity.len() > MAX_IDENTITY_BYTES || !identity.starts_with("https://") {
        return Err("identity must be the actor's https URI".into());
    }
    Ok(())
}

pub struct Engine {
    provider: Provider,
    identity: String,
    signers: HashMap<u16, SignatureKeyPair>,
}

impl Engine {
    /// A new client for the actor `identity`, with a fresh signing key for each suite's scheme.
    pub fn new(identity: &str) -> EResult<Self> {
        check_identity(identity)?;
        let provider = Provider::default();
        let mut signers = HashMap::new();
        for cs in SUITES {
            let scheme = cs.signature_algorithm();
            if signers.contains_key(&(scheme as u16)) {
                continue;
            }
            let kp = SignatureKeyPair::new(scheme).map_err(err("signing key"))?;
            kp.store(provider.storage()).map_err(err("store signing key"))?;
            signers.insert(scheme as u16, kp);
        }
        Ok(Self { provider, identity: identity.to_string(), signers })
    }

    /// The client's whole state, for the app to encrypt and keep. It holds private keys.
    pub fn snapshot(&self) -> EResult<String> {
        let values = self.provider.storage.values.read().map_err(|_| "storage lock".to_string())?;
        let mut pairs: Vec<(String, String)> = values.iter().map(|(k, v)| (B64.encode(k), B64.encode(v))).collect();
        pairs.sort();
        let snap = Snapshot {
            v: SNAPSHOT_VERSION,
            identity: self.identity.clone(),
            signers: self
                .signers
                .iter()
                .map(|(scheme, kp)| SignerRef { scheme: *scheme, public: B64.encode(kp.public()) })
                .collect(),
            values: pairs,
        };
        serde_json::to_string(&snap).map_err(err("snapshot"))
    }

    pub fn restore(snapshot: &str) -> EResult<Self> {
        let snap: Snapshot = serde_json::from_str(snapshot).map_err(err("snapshot"))?;
        if snap.v != SNAPSHOT_VERSION {
            return Err(format!("snapshot version {} not supported", snap.v));
        }
        check_identity(&snap.identity)?;
        let provider = Provider::default();
        {
            let mut map = provider.storage.values.write().map_err(|_| "storage lock".to_string())?;
            for (k, v) in snap.values {
                map.insert(B64.decode(k).map_err(err("snapshot key"))?, B64.decode(v).map_err(err("snapshot value"))?);
            }
        }
        let mut signers = HashMap::new();
        for s in snap.signers {
            let scheme = SignatureScheme::try_from(s.scheme).map_err(|_| "snapshot signer scheme".to_string())?;
            let public = B64.decode(s.public).map_err(err("snapshot signer"))?;
            let kp = SignatureKeyPair::read(provider.storage(), &public, scheme)
                .ok_or_else(|| "snapshot is missing a signing key".to_string())?;
            signers.insert(s.scheme, kp);
        }
        Ok(Self { provider, identity: snap.identity, signers })
    }

    pub fn identity(&self) -> &str {
        &self.identity
    }

    fn signer(&self, cs: Ciphersuite) -> EResult<&SignatureKeyPair> {
        self.signers
            .get(&(cs.signature_algorithm() as u16))
            .ok_or_else(|| "no signing key for this suite".to_string())
    }

    fn credential(&self, cs: Ciphersuite) -> EResult<CredentialWithKey> {
        Ok(CredentialWithKey {
            credential: BasicCredential::new(self.identity.as_bytes().to_vec()).into(),
            signature_key: self.signer(cs)?.public().into(),
        })
    }

    /// One fresh KeyPackage, as the base64 MLSMessage the spec's `content` holds, and its reference.
    pub fn key_package(&self, suite: &str, last_resort: bool) -> EResult<Value> {
        let cs = suite_from_name(suite)?;
        let mut builder = KeyPackage::builder();
        if last_resort {
            builder = builder.mark_as_last_resort();
        }
        let bundle = builder
            .build(cs, &self.provider, self.signer(cs)?, self.credential(cs)?)
            .map_err(err("key package"))?;
        let kp = bundle.key_package().clone();
        let reference = kp.hash_ref(self.provider.crypto()).map_err(err("key package ref"))?;
        Ok(json!({
            "content": mls_out_b64(&MlsMessageOut::from(kp))?,
            "ciphersuite": suite_name(cs),
            "ref": B64.encode(reference.tls_serialize_detached().map_err(err("key package ref"))?),
            "lastResort": last_resort,
        }))
    }

    /// Forgets a KeyPackage's private keys once it is removed from the actor's collection.
    pub fn forget_key_package(&self, reference: &str) -> EResult<()> {
        let bytes = b64d(reference, "key package ref")?;
        let reference = KeyPackageRef::tls_deserialize_exact(&bytes).map_err(err("key package ref"))?;
        self.provider
            .storage()
            .delete_key_package(&reference)
            .map_err(err("forget key package"))
    }

    /// Validates someone's KeyPackage (signature, lifetime, suite) and says whose it is.
    pub fn inspect_key_package(&self, content: &str) -> EResult<Value> {
        let kp = self.validated_key_package(content)?;
        let identity = identity_of(kp.leaf_node().credential()).ok_or_else(|| "credential is not basic".to_string())?;
        Ok(json!({
            "identity": identity,
            "ciphersuite": suite_name(kp.ciphersuite()),
            "signatureKey": B64.encode(kp.leaf_node().signature_key().as_slice()),
            "lastResort": kp.last_resort(),
        }))
    }

    fn validated_key_package(&self, content: &str) -> EResult<KeyPackage> {
        let bytes = b64d(content, "key package")?;
        let msg = MlsMessageIn::tls_deserialize_exact(&bytes).map_err(err("key package"))?;
        let kp_in = match msg.extract() {
            MlsMessageBodyIn::KeyPackage(kp) => kp,
            _ => return Err("not a KeyPackage".into()),
        };
        let kp = kp_in
            .validate(self.provider.crypto(), ProtocolVersion::Mls10)
            .map_err(err("key package invalid"))?;
        if !SUITES.contains(&kp.ciphersuite()) {
            return Err("unsupported ciphersuite".into());
        }
        Ok(kp)
    }

    fn load(&self, group_id: &str) -> EResult<MlsGroup> {
        let id = GroupId::from_slice(&b64d(group_id, "group id")?);
        MlsGroup::load(self.provider.storage(), &id)
            .map_err(err("load group"))?
            .ok_or_else(|| "unknown_group".to_string())
    }

    /// A new group of one (this client). Messages are always encrypted (PrivateMessage), and Welcomes carry the
    /// ratchet tree so a joiner needs nothing else.
    pub fn create_group(&self, suite: &str) -> EResult<Value> {
        let cs = suite_from_name(suite)?;
        let config = MlsGroupCreateConfig::builder()
            .ciphersuite(cs)
            .use_ratchet_tree_extension(true)
            .wire_format_policy(PURE_CIPHERTEXT_WIRE_FORMAT_POLICY)
            .build();
        let group = MlsGroup::new(&self.provider, self.signer(cs)?, &config, self.credential(cs)?)
            .map_err(err("create group"))?;
        Ok(json!({ "groupId": group_id_b64(group.group_id()), "ciphersuite": suite_name(cs), "epoch": group.epoch().as_u64() }))
    }

    /// Adds clients by their KeyPackages. The commit is pending until `merge_pending` (after the delivery
    /// service accepted it) or `clear_pending` (when another change won).
    pub fn add_members(&self, group_id: &str, key_packages: &[String]) -> EResult<Value> {
        if key_packages.is_empty() || key_packages.len() > MAX_ADD_AT_ONCE {
            return Err("add between 1 and 256 KeyPackages".into());
        }
        let mut group = self.load(group_id)?;
        let mut kps = Vec::with_capacity(key_packages.len());
        let mut added = Vec::new();
        for content in key_packages {
            let kp = self.validated_key_package(content)?;
            if kp.ciphersuite() != group.ciphersuite() {
                return Err("a KeyPackage's suite differs from the group's".into());
            }
            added.push(identity_of(kp.leaf_node().credential()).unwrap_or_default());
            kps.push(kp);
        }
        let signer = self.signer(group.ciphersuite())?;
        let (commit, welcome, _info) = group.add_members(&self.provider, signer, &kps).map_err(err("add members"))?;
        Ok(json!({
            "commit": mls_out_b64(&commit)?,
            "welcome": mls_out_b64(&welcome)?,
            "added": added,
            "epoch": group.epoch().as_u64(),
        }))
    }

    pub fn remove_members(&self, group_id: &str, leaves: &[u32]) -> EResult<Value> {
        let mut group = self.load(group_id)?;
        if leaves.is_empty() || leaves.iter().any(|l| *l == group.own_leaf_index().u32()) {
            return Err("name other members to remove; use leave for yourself".into());
        }
        let leaves: Vec<LeafNodeIndex> = leaves.iter().map(|l| LeafNodeIndex::new(*l)).collect();
        let signer = self.signer(group.ciphersuite())?;
        let (commit, welcome, _info) = group.remove_members(&self.provider, signer, &leaves).map_err(err("remove members"))?;
        Ok(json!({
            "commit": mls_out_b64(&commit)?,
            "welcome": match welcome { Some(w) => Value::String(mls_out_b64(&w)?), None => Value::Null },
            "epoch": group.epoch().as_u64(),
        }))
    }

    /// A proposal to remove this client; another member commits it.
    pub fn leave(&self, group_id: &str) -> EResult<Value> {
        let mut group = self.load(group_id)?;
        let signer = self.signer(group.ciphersuite())?;
        let proposal = group.leave_group(&self.provider, signer).map_err(err("leave"))?;
        Ok(json!({ "proposal": mls_out_b64(&proposal)? }))
    }

    /// Commits proposals this client received (a member leaving), so the group's tree reflects them. The commit
    /// is pending until `merge_pending`. Null when there is nothing to commit.
    pub fn commit_pending(&self, group_id: &str) -> EResult<Value> {
        let mut group = self.load(group_id)?;
        if !group.has_pending_proposals() {
            return Ok(Value::Null);
        }
        let signer = self.signer(group.ciphersuite())?;
        let (commit, welcome, _info) = group.commit_to_pending_proposals(&self.provider, signer).map_err(err("commit proposals"))?;
        Ok(json!({
            "commit": mls_out_b64(&commit)?,
            "welcome": match welcome { Some(w) => Value::String(mls_out_b64(&w)?), None => Value::Null },
        }))
    }

    pub fn merge_pending(&self, group_id: &str) -> EResult<Value> {
        let mut group = self.load(group_id)?;
        group.merge_pending_commit(&self.provider).map_err(err("merge"))?;
        Ok(json!({ "epoch": group.epoch().as_u64() }))
    }

    pub fn clear_pending(&self, group_id: &str) -> EResult<()> {
        let mut group = self.load(group_id)?;
        group.clear_pending_commit(self.provider.storage()).map_err(err("clear pending"))
    }

    /// Encrypts application data (the spec's Activity Streams JSON) for the group.
    pub fn encrypt(&self, group_id: &str, plaintext: &[u8]) -> EResult<String> {
        if plaintext.is_empty() || plaintext.len() > MAX_MESSAGE_BYTES {
            return Err("message empty or too large".into());
        }
        let mut group = self.load(group_id)?;
        if group.pending_commit().is_some() {
            return Err("pending_commit".into());
        }
        let signer = self.signer(group.ciphersuite())?;
        let out = group.create_message(&self.provider, signer, plaintext).map_err(err("encrypt"))?;
        mls_out_b64(&out)
    }

    /// Takes in any MLS message the delivery service handed over: a Welcome (joins the group), or a
    /// Private/PublicMessage for a group this client is in. `from` is the actor that delivered it (the activity's
    /// signed `actor`); when not empty, a message whose MLS sender is someone else is refused before it changes
    /// anything.
    pub fn process(&self, content: &str, from: &str) -> EResult<Value> {
        let bytes = b64d(content, "message")?;
        let msg = MlsMessageIn::tls_deserialize_exact(&bytes).map_err(err("message"))?;
        let protocol: ProtocolMessage = match msg.extract() {
            MlsMessageBodyIn::Welcome(welcome) => return self.join(welcome, from),
            MlsMessageBodyIn::PrivateMessage(m) => m.into(),
            MlsMessageBodyIn::PublicMessage(m) => m.into(),
            _ => return Err("not a message this client processes".into()),
        };
        let gid = group_id_b64(protocol.group_id());
        let mut group = self.load(&gid)?;
        let processed = group.process_message(&self.provider, protocol).map_err(err("process"))?;
        let sender_leaf = match processed.sender() {
            Sender::Member(leaf) => Some(leaf.u32()),
            _ => None,
        };
        let sender = identity_of(processed.credential());
        if !from.is_empty() && sender.as_deref() != Some(from) {
            return Err("sender_mismatch".into());
        }
        let epoch_before = group.epoch().as_u64();
        let base = |kind: &str| json!({ "kind": kind, "groupId": gid, "sender": sender, "senderLeaf": sender_leaf });
        match processed.into_content() {
            ProcessedMessageContent::ApplicationMessage(app) => {
                let mut v = base("application");
                v["plaintext"] = Value::String(B64.encode(app.into_bytes()));
                v["epoch"] = json!(epoch_before);
                Ok(v)
            }
            ProcessedMessageContent::ProposalMessage(p) => {
                group.store_pending_proposal(self.provider.storage(), *p).map_err(err("store proposal"))?;
                Ok(base("proposal"))
            }
            ProcessedMessageContent::ExternalJoinProposalMessage(_) => Err("external joins are not accepted".into()),
            ProcessedMessageContent::StagedCommitMessage(staged) => {
                let added: Vec<Value> = staged
                    .add_proposals()
                    .map(|p| json!(identity_of(p.add_proposal().key_package().leaf_node().credential())))
                    .collect();
                let removed: Vec<u32> = staged.remove_proposals().map(|p| p.remove_proposal().removed().u32()).collect();
                let self_removed = staged.self_removed();
                group.merge_staged_commit(&self.provider, *staged).map_err(err("merge commit"))?;
                let mut v = base("commit");
                v["added"] = Value::Array(added);
                v["removed"] = json!(removed);
                v["selfRemoved"] = json!(self_removed);
                v["epoch"] = json!(group.epoch().as_u64());
                Ok(v)
            }
            #[allow(unreachable_patterns)]
            _ => Err("unsupported message content".into()),
        }
    }

    fn join(&self, welcome: Welcome, from: &str) -> EResult<Value> {
        let config = MlsGroupJoinConfig::builder()
            .use_ratchet_tree_extension(true)
            .wire_format_policy(PURE_CIPHERTEXT_WIRE_FORMAT_POLICY)
            .build();
        let processed = ProcessedWelcome::new_from_welcome(&self.provider, &config, welcome).map_err(err("welcome"))?;
        // Which of this client's KeyPackages the inviter used, so the app removes it from the actor's collection.
        let used = match processed.own_key_package() {
            Some(kp) => Some(B64.encode(
                kp.hash_ref(self.provider.crypto())
                    .map_err(err("key package ref"))?
                    .tls_serialize_detached()
                    .map_err(err("key package ref"))?,
            )),
            None => None,
        };
        let staged = processed.into_staged_welcome(&self.provider, None).map_err(err("welcome"))?;
        let inviter = staged.welcome_sender().ok().and_then(|l| identity_of(l.credential()));
        if !from.is_empty() && inviter.as_deref() != Some(from) {
            return Err("sender_mismatch".into());
        }
        let group = staged.into_group(&self.provider).map_err(err("join"))?;
        if !SUITES.contains(&group.ciphersuite()) {
            return Err("unsupported ciphersuite".into());
        }
        Ok(json!({
            "kind": "joined",
            "groupId": group_id_b64(group.group_id()),
            "usedKeyPackage": used,
            "sender": inviter,
            "ciphersuite": suite_name(group.ciphersuite()),
            "epoch": group.epoch().as_u64(),
        }))
    }

    /// Who is in the group: each client's leaf, actor identity and signing key (for safety numbers).
    pub fn members(&self, group_id: &str) -> EResult<Value> {
        let group = self.load(group_id)?;
        let own = group.own_leaf_index().u32();
        let members: Vec<Value> = group
            .members()
            .map(|m| {
                json!({
                    "leaf": m.index.u32(),
                    "identity": identity_of(&m.credential),
                    "signatureKey": B64.encode(&m.signature_key),
                    "self": m.index.u32() == own,
                })
            })
            .collect();
        Ok(json!({ "epoch": group.epoch().as_u64(), "ciphersuite": suite_name(group.ciphersuite()), "members": members }))
    }

    /// Removes a group's state from this client (after leaving or being removed).
    pub fn forget_group(&self, group_id: &str) -> EResult<()> {
        let mut group = self.load(group_id)?;
        group.delete(self.provider.storage()).map_err(err("forget group"))
    }
}

/// The JavaScript face of `Engine`. Structured results come back as JSON strings.
#[wasm_bindgen]
pub struct MlsClient(Engine);

fn js<T>(r: EResult<T>) -> Result<T, JsError> {
    r.map_err(|e| JsError::new(&e))
}

#[wasm_bindgen]
impl MlsClient {
    pub fn create(identity: &str) -> Result<MlsClient, JsError> {
        js(Engine::new(identity)).map(MlsClient)
    }
    pub fn restore(snapshot: &str) -> Result<MlsClient, JsError> {
        js(Engine::restore(snapshot)).map(MlsClient)
    }
    pub fn snapshot(&self) -> Result<String, JsError> {
        js(self.0.snapshot())
    }
    pub fn identity(&self) -> String {
        self.0.identity().to_string()
    }
    #[wasm_bindgen(js_name = keyPackage)]
    pub fn key_package(&self, suite: &str, last_resort: bool) -> Result<String, JsError> {
        js(self.0.key_package(suite, last_resort).map(|v| v.to_string()))
    }
    #[wasm_bindgen(js_name = forgetKeyPackage)]
    pub fn forget_key_package(&self, reference: &str) -> Result<(), JsError> {
        js(self.0.forget_key_package(reference))
    }
    #[wasm_bindgen(js_name = inspectKeyPackage)]
    pub fn inspect_key_package(&self, content: &str) -> Result<String, JsError> {
        js(self.0.inspect_key_package(content).map(|v| v.to_string()))
    }
    #[wasm_bindgen(js_name = createGroup)]
    pub fn create_group(&self, suite: &str) -> Result<String, JsError> {
        js(self.0.create_group(suite).map(|v| v.to_string()))
    }
    #[wasm_bindgen(js_name = addMembers)]
    pub fn add_members(&self, group_id: &str, key_packages: Vec<String>) -> Result<String, JsError> {
        js(self.0.add_members(group_id, &key_packages).map(|v| v.to_string()))
    }
    #[wasm_bindgen(js_name = removeMembers)]
    pub fn remove_members(&self, group_id: &str, leaves: Vec<u32>) -> Result<String, JsError> {
        js(self.0.remove_members(group_id, &leaves).map(|v| v.to_string()))
    }
    pub fn leave(&self, group_id: &str) -> Result<String, JsError> {
        js(self.0.leave(group_id).map(|v| v.to_string()))
    }
    #[wasm_bindgen(js_name = commitPending)]
    pub fn commit_pending(&self, group_id: &str) -> Result<String, JsError> {
        js(self.0.commit_pending(group_id).map(|v| v.to_string()))
    }
    #[wasm_bindgen(js_name = mergePending)]
    pub fn merge_pending(&self, group_id: &str) -> Result<String, JsError> {
        js(self.0.merge_pending(group_id).map(|v| v.to_string()))
    }
    #[wasm_bindgen(js_name = clearPending)]
    pub fn clear_pending(&self, group_id: &str) -> Result<(), JsError> {
        js(self.0.clear_pending(group_id))
    }
    pub fn encrypt(&self, group_id: &str, plaintext: &[u8]) -> Result<String, JsError> {
        js(self.0.encrypt(group_id, plaintext))
    }
    pub fn process(&self, content: &str, from: &str) -> Result<String, JsError> {
        js(self.0.process(content, from).map(|v| v.to_string()))
    }
    pub fn members(&self, group_id: &str) -> Result<String, JsError> {
        js(self.0.members(group_id).map(|v| v.to_string()))
    }
    #[wasm_bindgen(js_name = forgetGroup)]
    pub fn forget_group(&self, group_id: &str) -> Result<(), JsError> {
        js(self.0.forget_group(group_id))
    }
}

#[wasm_bindgen(js_name = supportedSuites)]
pub fn supported_suites() -> Vec<String> {
    SUITES.iter().map(|cs| suite_name(*cs).to_string()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const ALICE: &str = "https://pod.example/alice";
    const BOB: &str = "https://other.example/users/bob";
    const X25519: &str = "MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519";
    const P256: &str = "MLS_128_DHKEMP256_AES128GCM_SHA256_P256";

    fn kp(e: &Engine, suite: &str) -> String {
        e.key_package(suite, false).unwrap()["content"].as_str().unwrap().to_string()
    }

    fn chat(suite: &str) {
        let alice = Engine::new(ALICE).unwrap();
        let bob = Engine::new(BOB).unwrap();
        let bob_phone = Engine::new(BOB).unwrap();
        let g = alice.create_group(suite).unwrap()["groupId"].as_str().unwrap().to_string();
        let add = alice.add_members(&g, &[kp(&bob, suite), kp(&bob_phone, suite)]).unwrap();
        assert_eq!(add["added"], json!([BOB, BOB]));
        alice.merge_pending(&g).unwrap();
        let welcome = add["welcome"].as_str().unwrap();
        for b in [&bob, &bob_phone] {
            let j = b.process(welcome, "").unwrap();
            assert!(j["usedKeyPackage"].is_string());
            assert_eq!(j["kind"], "joined");
            assert_eq!(j["groupId"], g);
            assert_eq!(j["sender"], ALICE);
        }
        let ct = alice.encrypt(&g, br#"{"type":"Create"}"#).unwrap();
        for b in [&bob, &bob_phone] {
            let m = b.process(&ct, "").unwrap();
            assert_eq!(m["kind"], "application");
            assert_eq!(m["sender"], ALICE);
            assert_eq!(B64.decode(m["plaintext"].as_str().unwrap()).unwrap(), br#"{"type":"Create"}"#);
        }
        // A message delivered by someone other than its MLS sender is refused (and not shown).
        let forged = alice.encrypt(&g, b"forged").unwrap();
        assert_eq!(bob.process(&forged, BOB).unwrap_err(), "sender_mismatch");
        // A reply from one of Bob's clients reaches Alice and Bob's other client.
        let reply = bob_phone.encrypt(&g, b"hi").unwrap();
        assert_eq!(alice.process(&reply, "").unwrap()["sender"], BOB);
        assert_eq!(bob.process(&reply, "").unwrap()["kind"], "application");
        // State survives a snapshot round trip, and the restored client keeps reading.
        let alice2 = Engine::restore(&alice.snapshot().unwrap()).unwrap();
        let ct2 = bob.encrypt(&g, b"after restore").unwrap();
        assert_eq!(B64.decode(alice2.process(&ct2, "").unwrap()["plaintext"].as_str().unwrap()).unwrap(), b"after restore");
        // Removing a client: the others follow the commit, the removed one is told.
        let members = alice2.members(&g).unwrap();
        let phone_leaf = members["members"].as_array().unwrap().iter().find(|m| m["leaf"] == 2).unwrap()["leaf"].as_u64().unwrap() as u32;
        let rm = alice2.remove_members(&g, &[phone_leaf]).unwrap();
        alice2.merge_pending(&g).unwrap();
        let c = bob.process(rm["commit"].as_str().unwrap(), ALICE).unwrap();
        assert_eq!(c["kind"], "commit");
        assert_eq!(c["removed"], json!([phone_leaf]));
        let gone = bob_phone.process(rm["commit"].as_str().unwrap(), "").unwrap();
        assert_eq!(gone["selfRemoved"], true);
        assert_eq!(alice2.members(&g).unwrap()["members"].as_array().unwrap().len(), 2);
        // Bob leaves: his proposal is committed by Alice, and the group is down to Alice.
        let leave = bob.leave(&g).unwrap();
        assert_eq!(alice2.process(leave["proposal"].as_str().unwrap(), BOB).unwrap()["kind"], "proposal");
        let commit = alice2.commit_pending(&g).unwrap();
        assert!(commit["commit"].is_string());
        alice2.merge_pending(&g).unwrap();
        assert_eq!(alice2.members(&g).unwrap()["members"].as_array().unwrap().len(), 1);
        assert!(alice2.commit_pending(&g).unwrap().is_null());
    }

    #[test]
    fn chat_x25519() {
        chat(X25519);
    }

    #[test]
    fn chat_p256() {
        chat(P256);
    }

    #[test]
    fn key_package_inspection_and_limits() {
        let bob = Engine::new(BOB).unwrap();
        let alice = Engine::new(ALICE).unwrap();
        let info = alice.inspect_key_package(&kp(&bob, X25519)).unwrap();
        assert_eq!(info["identity"], BOB);
        assert_eq!(info["ciphersuite"], X25519);
        assert!(alice.inspect_key_package("bm90IG1scw==").is_err());
        assert!(Engine::new("http://insecure.example/a").is_err());
        let g = alice.create_group(X25519).unwrap()["groupId"].as_str().unwrap().to_string();
        assert!(alice.add_members(&g, &[kp(&bob, P256)]).is_err(), "suite mismatch is refused");
        assert!(alice.process(&kp(&bob, X25519), "").is_err(), "a KeyPackage is not a message");
    }

    #[test]
    fn pending_commit_blocks_sending_until_merged_or_cleared() {
        let alice = Engine::new(ALICE).unwrap();
        let bob = Engine::new(BOB).unwrap();
        let g = alice.create_group(X25519).unwrap()["groupId"].as_str().unwrap().to_string();
        alice.add_members(&g, &[kp(&bob, X25519)]).unwrap();
        assert_eq!(alice.encrypt(&g, b"x").unwrap_err(), "pending_commit");
        alice.clear_pending(&g).unwrap();
        assert!(alice.encrypt(&g, b"x").is_ok());
    }

    #[test]
    fn last_resort_key_package_is_marked() {
        let bob = Engine::new(BOB).unwrap();
        let v = bob.key_package(X25519, true).unwrap();
        assert_eq!(v["lastResort"], true);
        let alice = Engine::new(ALICE).unwrap();
        assert_eq!(alice.inspect_key_package(v["content"].as_str().unwrap()).unwrap()["lastResort"], true);
    }
}

#[cfg(test)]
mod key_package_ref_tests {
    use super::*;

    #[test]
    fn welcome_names_the_key_package_it_used() {
        let alice = Engine::new("https://pod.example/alice").unwrap();
        let bob = Engine::new("https://other.example/bob").unwrap();
        let suite = "MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519";
        let published = bob.key_package(suite, false).unwrap();
        let g = alice.create_group(suite).unwrap()["groupId"].as_str().unwrap().to_string();
        let add = alice.add_members(&g, &[published["content"].as_str().unwrap().to_string()]).unwrap();
        alice.merge_pending(&g).unwrap();
        let joined = bob.process(add["welcome"].as_str().unwrap(), "https://pod.example/alice").unwrap();
        assert_eq!(joined["usedKeyPackage"], published["ref"]);
        // A ref it has already used can be forgotten without error, and a bad ref is refused.
        assert!(bob.forget_key_package(published["ref"].as_str().unwrap()).is_ok());
        assert!(bob.forget_key_package("/w==").is_err());
    }
}
