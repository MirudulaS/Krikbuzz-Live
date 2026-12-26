import { useAuth } from "../../auth/context/AuthContext.jsx";
import { useChat } from "../hooks/useChat.js";
import { EmptyState, ErrorState, SkeletonBlock } from "../../../shared/components/StateViews.jsx";
import ChatMessageList from "./ChatMessageList.jsx";
import ChatComposer from "./ChatComposer.jsx";

function ChatSkeleton() {
  return (
    <section className="card chat-card" aria-label="Match chat" aria-busy="true">
      <span className="sr-only">Loading chat</span>
      <SkeletonBlock className="skeleton--title" />
      <SkeletonBlock className="skeleton--row" />
      <SkeletonBlock className="skeleton--row" />
    </section>
  );
}

export default function ChatPanel({ matchId }) {
  const { user } = useAuth();
  const chat = useChat(matchId);
  const isAdmin = user?.role === "admin";

  if (chat.loading && chat.messages.length === 0 && !chat.error) {
    return <ChatSkeleton />;
  }

  return (
    <section className="card chat-card" aria-labelledby="match-chat-title">
      <header className="chat-card__head">
        <p className="eyebrow">Conversation</p>
        <h2 id="match-chat-title" className="card-title">
          Match chat
        </h2>
        <p className="card-subtitle">
          Messages are shared with everyone watching this match.
        </p>
      </header>

      {chat.error && chat.messages.length === 0 ? (
        <ErrorState
          title="Could not load chat"
          message={chat.error}
          onRetry={chat.refresh}
        />
      ) : chat.messages.length === 0 ? (
        <EmptyState
          title="No messages yet"
          message="Be the first to say something."
        />
      ) : (
        <ChatMessageList
          messages={chat.messages}
          hasMore={chat.hasMore}
          loadingMore={chat.loadingMore}
          onLoadOlder={chat.loadOlder}
          isAdmin={isAdmin}
          currentUserId={user?.id}
          deletingId={chat.deletingId}
          onDelete={chat.deleteMessage}
        />
      )}

      {chat.loadMoreError ? (
        <p className="chat-card__inline-error" role="alert">
          {chat.loadMoreError}
        </p>
      ) : null}

      <ChatComposer
        onSend={chat.send}
        sending={chat.sending}
        error={chat.sendError}
      />
    </section>
  );
}
