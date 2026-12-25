// Display helpers for predictions. Points and status always come from the backend.

// The backend stores over 0 as the first over. Fans see "Over 1".
export function overLabel(over) {
  return Number.isInteger(over) && over >= 0 ? `Over ${over + 1}` : "Over —";
}

export function windowKey(open) {
  return `${open.cycle}:${open.innings}:${open.over}`;
}

export function isValidOpenWindow(open) {
  return (
    Boolean(open) &&
    typeof open === "object" &&
    Number.isInteger(open.cycle) &&
    open.cycle >= 1 &&
    (open.innings === 1 || open.innings === 2) &&
    Number.isInteger(open.over) &&
    open.over >= 0
  );
}

export function predictionForOver(predictions, open) {
  return (
    predictions.find(
      (prediction) =>
        prediction.cycle === open.cycle &&
        prediction.innings === open.innings &&
        prediction.over === open.over,
    ) ?? null
  );
}
