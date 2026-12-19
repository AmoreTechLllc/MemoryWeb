import { useSyncExternalStore } from "react";

export type Message = { fromMe: boolean; text: string; when: string };
export type Conversation = { id: string; name: string; when: string; snippet: string; unread: number; online: boolean; avatar: string; messages: Message[] };

export type MessageRequest = { id: string; name: string; text: string; avatar: string };

const initialConversations: Conversation[] = [
  { id: "marina", name: "Marina Oyelaran", when: "2m", snippet: "Sent you the council filing — page 14 has the revised spec.", unread: 2, online: true, avatar: "marina", messages: [{ fromMe: false, text: "Sent you the council filing — page 14 has the revised spec.", when: "2m" }, { fromMe: true, text: "Thank you. I’ll read it tonight and reply properly.", when: "1m" }] },
  { id: "harbour-watch", name: "Harbour Watch", when: "18m", snippet: "You: will read tonight and reply properly", unread: 0, online: true, avatar: "harbour-watch", messages: [{ fromMe: false, text: "The next hearing has moved to Thursday morning.", when: "1h" }, { fromMe: true, text: "Will read tonight and reply properly.", when: "18m" }] },
  { id: "tomasz", name: "Tomasz Reid", when: "1h", snippet: "Photo", unread: 1, online: false, avatar: "tomasz", messages: [{ fromMe: false, text: "Got the contact sheets back. The third frame is the one.", when: "1h" }] },
  { id: "della", name: "Della Nwankwo", when: "4h", snippet: "That thread got out of hand fast.", unread: 0, online: false, avatar: "della", messages: [{ fromMe: true, text: "Did you see the discussion under the darkroom post?", when: "5h" }, { fromMe: false, text: "That thread got out of hand fast.", when: "4h" }] },
  { id: "shingle", name: "Shingle & Salt", when: "Mon", snippet: "You: thanks — same time next week?", unread: 0, online: false, avatar: "shingle", messages: [{ fromMe: false, text: "We’re meeting by the old slipway next Monday.", when: "Mon" }, { fromMe: true, text: "Thanks — same time next week?", when: "Mon" }] },
  { id: "ivo", name: "Ivo Lindqvist", when: "Sun", snippet: "Reacted to your post", unread: 0, online: false, avatar: "ivo", messages: [{ fromMe: false, text: "Reacted to your post about the print exchange. I’d love to join the next one.", when: "Sun" }] },
];

// Also the people suggested for a new message
export const suggestedPeople: MessageRequest[] = [
  { id: "req-1", name: "Nia Bello", text: "Hi Mara, I saw your photos from the coast and wanted to ask about the camera you use.", avatar: "nia" },
  { id: "req-2", name: "Elliot Green", text: "We met at the community print night last month.", avatar: "elliot" },
  { id: "req-3", name: "Rae Okafor", text: "Could I share a local darkroom event with you?", avatar: "rae" },
  { id: "req-4", name: "Pavel Mirov", text: "Hello — I think we follow some of the same coastal feeds.", avatar: "pavel" },
];


// Shared by the inbox, requests, new message and conversation pages
let state = { conversations: initialConversations, requests: suggestedPeople };
const listeners = new Set<() => void>();

function update(change: Partial<typeof state>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useMessages() {
  return useSyncExternalStore(subscribe, () => state);
}

export function markRead(id: string) {
  if (!state.conversations.some((item) => item.id === id && item.unread > 0)) return;
  update({ conversations: state.conversations.map((item) => item.id === id ? { ...item, unread: 0 } : item) });
}

// Returns the conversation's id, creating it if it's new
export function startConversation(contact: MessageRequest) {
  const id = `contact-${contact.id}`;
  if (!state.conversations.some((item) => item.id === id)) {
    update({
      conversations: [
        { id, name: contact.name, when: "now", snippet: "Start a conversation", unread: 0, online: false, avatar: contact.avatar, messages: [] },
        ...state.conversations,
      ],
    });
  }
  return id;
}

export function sendMessage(id: string, text: string) {
  update({
    conversations: state.conversations.map((item) => item.id === id
      ? { ...item, when: "now", snippet: text, messages: [...item.messages, { fromMe: true, text, when: "now" }] }
      : item),
  });
}

export function removeRequest(id: string) {
  update({ requests: state.requests.filter((item) => item.id !== id) });
}
