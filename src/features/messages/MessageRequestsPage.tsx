import { Page } from "framework7-react";
import Avatar from "../../components/ui/Avatar";
import { designAvatar } from "../../lib/designAssets";
import { removeRequest, startConversation, useMessages, type MessageRequest } from "../../lib/messages";
import { goInstead } from "../../lib/nav";
import MessageNavbar from "./MessageNavbar";

export default function MessageRequestsPage() {
  const { requests } = useMessages();
  const accept = (request: MessageRequest) => {
    removeRequest(request.id);
    goInstead(`/messages/${startConversation(request)}/`);
  };

  return (
    <Page>
      <MessageNavbar title="Message requests" />
      <div className="px-5 py-4"><h2 className="font-serif text-xl font-semibold">Requests</h2><p className="mt-1 text-sm text-ink2">Messages from people you do not follow. They will not know you have seen a request until you accept.</p></div><div className="flex flex-col gap-px border-y border-rule bg-rule">{requests.map((request) => <article key={request.id} className="bg-surface px-5 py-4"><div className="flex items-center gap-3"><Avatar name={request.name} src={designAvatar(request.name)} size={42}/><div className="font-semibold">{request.name}</div></div><p className="mt-3 text-sm leading-relaxed">{request.text}</p><div className="mt-3 flex gap-2"><button type="button" onClick={() => accept(request)} className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-bg">Accept</button><button type="button" onClick={() => removeRequest(request.id)} className="rounded-full border border-rule px-4 py-2 text-xs font-semibold">Delete</button></div></article>)}</div>{requests.length === 0 && <p className="px-5 py-8 text-center text-sm text-ink2">No message requests.</p>}
    </Page>
  );
}
