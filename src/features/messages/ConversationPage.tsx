import { useEffect, useState, type FormEvent } from "react";
import { Page } from "framework7-react";
import type { Router } from "framework7/types";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import { designAvatar } from "../../lib/designAssets";
import { markRead, sendMessage, useMessages } from "../../lib/messages";
import { useKeyboardInset } from "../../lib/useKeyboardInset";
import MessageNavbar from "./MessageNavbar";

export default function ConversationPage({ f7route }: { f7route: Router.Route }) {
  const id = f7route.params.id;
  const conversation = useMessages().conversations.find((item) => item.id === id);
  const [draft, setDraft] = useState("");
  const keyboardInset = useKeyboardInset();

  useEffect(() => {
    if (id) markRead(id);
  }, [id]);

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !id) return;
    sendMessage(id, text);
    setDraft("");
  };

  if (!conversation) {
    return (
      <Page>
        <MessageNavbar title="Message" />
        <p className="px-5 py-8 text-center text-sm text-ink2">This conversation isn’t available.</p>
      </Page>
    );
  }

  return (
    <Page>
      <MessageNavbar title={conversation.name} compose />
      <div className="flex min-h-full flex-col gap-3 px-4 pt-5 pb-[calc(env(safe-area-inset-bottom)+84px)]">{conversation.messages.length ? conversation.messages.map((message, index) => <div key={`${conversation.id}-${index}`} className={`flex ${message.fromMe ? "justify-end" : "justify-start"}`}><div className={`max-w-[82%] rounded-[20px] px-4 py-2.5 ${message.fromMe ? "rounded-br-md bg-accent text-white" : "rounded-bl-md bg-chip text-ink"}`}><p className="whitespace-pre-wrap text-[14px] leading-relaxed">{message.text}</p><time className={`mt-1 block text-right font-mono text-[9px] ${message.fromMe ? "text-white/70" : "text-ink2"}`}>{message.when}</time></div></div>) : <div className="m-auto text-center"><Avatar name={conversation.name} src={designAvatar(conversation.name)} size={58} /><h2 className="mt-3 font-semibold">{conversation.name}</h2><p className="mt-1 text-sm text-ink2">This is the beginning of your conversation.</p></div>}</div>
      <form
        slot="fixed"
        onSubmit={send}
        className="absolute inset-x-0 bottom-0 z-[600] flex items-center gap-2 border-t border-rule bg-surface px-4 pt-3"
        style={{ bottom: keyboardInset, paddingBottom: keyboardInset ? 12 : "calc(env(safe-area-inset-bottom) + 12px)" }}
      >
        <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a message…" aria-label="Message" className="min-w-0 flex-1 rounded-full border border-rule bg-bg px-4 py-2.5 text-[16px] outline-none" />
        <button type="submit" disabled={!draft.trim()} aria-label="Send message" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-white disabled:opacity-50"><Icon name="paper-plane-right" size={18} /></button>
      </form>
    </Page>
  );
}
