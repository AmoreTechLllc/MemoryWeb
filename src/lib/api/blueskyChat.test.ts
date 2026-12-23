import { afterEach, describe, expect, it, vi } from "vitest";
import { blueskyConversationWith, conversationOf, messageOf, sendBlueskyText } from "./blueskyChat";

const convo = {
  id: "c1",
  rev: "r1",
  members: [
    { did: "did:plc:me", handle: "me.example" },
    { did: "did:plc:bob", handle: "bob.bsky.social", displayName: "Bob", avatar: "https://cdn.example/bob.jpg" },
  ],
  lastMessage: { $type: "chat.bsky.convo.defs#messageView", id: "m2", text: "hi", sender: { did: "did:plc:bob" }, sentAt: "2026-12-23T10:00:00Z" },
  unreadCount: 2,
  status: "request",
  muted: false,
};

function answer(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => vi.unstubAllGlobals());

describe("Bluesky chat", () => {
  it("reads a conversation as the chat service gives it", () => {
    expect(conversationOf(convo)).toEqual({
      id: "c1",
      members: [
        { did: "did:plc:me", handle: "@me.example", name: "me.example", avatarUrl: undefined },
        { did: "did:plc:bob", handle: "@bob.bsky.social", name: "Bob", avatarUrl: "https://cdn.example/bob.jpg" },
      ],
      last: { id: "m2", text: "hi", sender: "did:plc:bob", at: "2026-12-23T10:00:00Z", deleted: false },
      unread: 2,
      request: true,
      muted: false,
    });
    expect(conversationOf({ members: [] })).toBeNull();
  });

  it("shows a deleted message without its text", () => {
    expect(messageOf({ $type: "chat.bsky.convo.defs#deletedMessageView", id: "m1", sender: { did: "did:plc:bob" }, sentAt: "x", text: "secret" })).toMatchObject({ deleted: true, text: "" });
    expect(messageOf({ id: "m1" })).toBeNull();
  });

  it("checks that someone takes messages before making the chat", async () => {
    const fetch = vi.fn(async (url: string) => {
      if (url.includes("getConvoAvailability")) return answer(200, { canChat: false });
      return answer(200, { convo });
    });
    vi.stubGlobal("fetch", fetch);
    await expect(blueskyConversationWith("did:plc:bob")).rejects.toThrow(/don't take messages/);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0]![0])).toContain("/v1/chat/bsky/chat.bsky.convo.getConvoAvailability?members=did%3Aplc%3Abob");
  });

  it("uses the conversation that exists, and makes one when there is none", async () => {
    let made = false;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.includes("getConvoAvailability")) return answer(200, { canChat: true });
      made = true;
      return answer(200, { convo });
    }));
    await expect(blueskyConversationWith("did:plc:bob")).resolves.toMatchObject({ id: "c1" });
    expect(made).toBe(true);
  });

  it("sends the text, and passes on the chat service's refusal in plain words", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
      expect(JSON.parse(String(init?.body))).toEqual({ convoId: "c1", message: { text: "hello" } });
      return answer(400, { error: { code: "BSKY_CHAT_REFUSED", message: "recipient has disabled incoming messages", details: { upstream: "InvalidRequest" } } });
    }));
    await expect(sendBlueskyText("c1", "  hello ")).rejects.toThrow("They don't take messages on Bluesky.");
    await expect(sendBlueskyText("c1", "   ")).rejects.toThrow("Write something first.");
  });
});
