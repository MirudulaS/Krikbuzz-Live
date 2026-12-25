// Shows the status result exactly as the backend returns it.
export default function PredictionResult({ prediction }) {
  if (prediction.status === "pending") {
    return <span className="prediction-result prediction-result--pending">Awaiting result</span>;
  }

  return (
    <span className="prediction-result">
      <strong>{prediction.points} pts</strong>
      {prediction.status === "scored" && Number.isInteger(prediction.actualRuns) ? (
        <span className="prediction-result__runs"> · {prediction.actualRuns} runs</span>
      ) : null}
    </span>
  );
}
