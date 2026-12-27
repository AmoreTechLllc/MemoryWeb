import { t } from "@lingui/core/macro";
import { useState } from "react";
import Icon from "../../components/ui/Icon";
import Picture from "../../components/Picture";
import type { PostedFile } from "../../lib/api/publish";

const MAX_ALT = 1500;
const DESCRIBE: Record<PostedFile["type"], string> = { image: t`Describe this picture…`, gif: t`Describe this GIF…`, video: t`Describe this video…`, audio: t`Describe this audio…` };
const NOUN: Record<PostedFile["type"], string> = { image: "picture", gif: "GIF", video: "video", audio: "audio" };

/** The files of a post that is being edited: they stay, and what describes them can be changed. */
export default function PostedMedia({ files, alts, onChange }: { files: PostedFile[]; alts: Record<string, string>; onChange: (id: string, alt: string) => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  if (files.length === 0) return null;
  return <div className="mt-3 grid grid-cols-2 gap-2">
    {files.map((file, index) => {
      const alt = alts[file.id] ?? file.alt;
      const still = file.media?.poster ?? (file.type === "image" || file.type === "gif" ? file.media?.url : undefined);
      const name = `${NOUN[file.type]} ${index + 1}`;
      return <div key={`${file.id}:${index}`} className="relative overflow-hidden rounded-xl border border-rule bg-tint">
        <div className="relative aspect-square">
          {still
            ? <Picture src={still} alt={alt} loading="lazy" className="h-full w-full object-cover"/>
            : <span role="img" aria-label={alt || name} className="grid h-full w-full place-items-center text-ink2"><Icon name={file.type === "audio" ? "music-note" : file.type === "video" ? "play" : "image"} size={22}/></span>}
          <button type="button" onClick={() => setEditing(editing === file.id ? null : file.id)} aria-label={alt.trim() ? t`Edit alt text for ${name}` : t`Add alt text for ${name}`} aria-expanded={editing === file.id} className={`absolute bottom-1.5 left-1.5 rounded-[5px] border border-white/30 px-1.5 py-[3px] font-mono text-[9px] tracking-[0.05em] text-white after:absolute after:-inset-3 ${alt.trim() ? "bg-accent" : "bg-black/65"}`}>{alt.trim() ? "ALT" : "+ ALT"}</button>
        </div>
        {editing === file.id && <textarea autoFocus rows={3} maxLength={MAX_ALT} aria-label={t`Alt text for ${name}`} value={alt} onChange={(event) => onChange(file.id, event.target.value)} onBlur={() => setEditing(null)} placeholder={DESCRIBE[file.type]} className="block w-full resize-none bg-surface px-2.5 py-2 text-xs leading-relaxed outline-none"/>}
      </div>;
    })}
  </div>;
}
