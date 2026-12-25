const LABELS = {
  pending: "Pending",
  scored: "Scored",
  void: "Void",
};

export default function PredictionStatus({ status }) {
  return (
    <span className={`prediction-status prediction-status--${status}`}>
      {LABELS[status] ?? "Unknown"}
    </span>
  );
}
