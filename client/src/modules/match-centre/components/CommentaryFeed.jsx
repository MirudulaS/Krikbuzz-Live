import { useEffect, useRef, useState } from "react";
import { useLiveSelector } from "../../live-engine/hooks/useLiveConnection.js";
import DeliveryItem from "./DeliveryItem.jsx";
import { EmptyState } from "../../../shared/components/StateViews.jsx";

const PAGE_SIZE = 40;
const BOTTOM_GAP_PX = 48;

export default function CommentaryFeed() {
  const balls = useLiveSelector((state) => state.balls);
  const lastBallSeq = useLiveSelector((state) => state.lastBallSeq);
  const loading = useLiveSelector((state) => state.loading);

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [autoScroll, setAutoScroll] = useState(true);
  const [unseen, setUnseen] = useState(0);

  const listRef = useRef(null);
  const nearBottomRef = useRef(true);
  const autoScrollRef = useRef(true);
  const prevMaxSeqRef = useRef(0);
  const anchorRef = useRef(null);

  const visible = balls.slice(-visibleCount);
  const hiddenCount = Math.max(0, balls.length - visible.length);

  const scrollToBottom = () => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    nearBottomRef.current = true;
    setUnseen(0);
  };

  useEffect(() => {
    autoScrollRef.current = autoScroll;
  }, [autoScroll]);

  // Track new deliveries for auto-scroll and the "New updates" button.
  useEffect(() => {
    if (balls.length === 0) {
      prevMaxSeqRef.current = 0;
      setUnseen(0);
      return;
    }
    const maxSeq = balls.at(-1)?.seq ?? 0;
    const previousMax = prevMaxSeqRef.current;
    prevMaxSeqRef.current = maxSeq;
    if (maxSeq <= previousMax) return;

    if (previousMax === 0) {
      // First load: start at the latest delivery.
      scrollToBottom();
      return;
    }
    const added = balls.filter((ball) => ball.seq > previousMax).length;
    if (autoScrollRef.current && nearBottomRef.current) {
      scrollToBottom();
    } else if (added > 0) {
      setUnseen((count) => count + added);
    }
  }, [balls]);

  // Keep the reading position when older deliveries are added on top.
  useEffect(() => {
    if (anchorRef.current !== null && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight - anchorRef.current;
      anchorRef.current = null;
    }
  }, [visibleCount]);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < BOTTOM_GAP_PX;
    nearBottomRef.current = nearBottom;
    if (nearBottom && unseen > 0) setUnseen(0);
  };

  const handleAutoScroll = (event) => {
    const next = event.target.checked;
    setAutoScroll(next);
    if (next) scrollToBottom();
  };

  const handleShowOlder = () => {
    const el = listRef.current;
    if (el) anchorRef.current = el.scrollHeight - el.scrollTop;
    setVisibleCount((count) => count + PAGE_SIZE);
  };

  return (
    <section className="card commentary" aria-labelledby="commentary-title">
      <header className="commentary__head">
        <div>
          <h2 id="commentary-title" className="card-title">
            Ball-by-ball commentary
          </h2>
          <p className="card-subtitle">
            {balls.length > 0
              ? `${balls.length} deliver${balls.length === 1 ? "y" : "ies"} in this cycle`
              : "Historical and live deliveries"}
          </p>
        </div>
        <label className="switch">
          <input type="checkbox" checked={autoScroll} onChange={handleAutoScroll} />
          <span>Auto-scroll</span>
        </label>
      </header>

      {loading && balls.length === 0 ? (
        <div className="commentary__skeleton" aria-hidden="true">
          {[0, 1, 2, 3].map((item) => (
            <span key={item} className="skeleton skeleton--row" />
          ))}
        </div>
      ) : balls.length === 0 ? (
        <EmptyState
          title="No deliveries yet"
          message="Commentary will appear here when the first ball is bowled."
        />
      ) : (
        <>
          {hiddenCount > 0 && (
            <button type="button" className="btn btn--ghost commentary__older" onClick={handleShowOlder}>
              Show {Math.min(PAGE_SIZE, hiddenCount)} older deliver{Math.min(PAGE_SIZE, hiddenCount) === 1 ? "y" : "ies"}
            </button>
          )}
          <ol
            className="commentary__list"
            ref={listRef}
            onScroll={handleScroll}
            tabIndex={0}
            aria-label="Ball-by-ball commentary, oldest first"
          >
            {visible.map((ball) => (
              <DeliveryItem key={ball.seq} ball={ball} isNew={ball.seq === lastBallSeq} />
            ))}
          </ol>
          {unseen > 0 && (
            <button type="button" className="btn btn--primary commentary__new" onClick={scrollToBottom}>
              {unseen} new update{unseen === 1 ? "" : "s"}
            </button>
          )}
        </>
      )}
    </section>
  );
}
