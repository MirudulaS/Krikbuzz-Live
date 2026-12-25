export default function PredictionOptions({ buckets, counts, selected, onSelect, disabled }) {
  return (
    <fieldset className="prediction-options" disabled={disabled}>
      <legend className="prediction-options__legend">Runs in the next over</legend>
      <div className="prediction-options__grid">
        {buckets.map((bucket) => {
          const id = `prediction-bucket-${bucket}`;
          const count = Number.isInteger(counts?.[bucket]) ? counts[bucket] : null;

          return (
            <label
              key={bucket}
              htmlFor={id}
              className={`prediction-option${selected === bucket ? " is-selected" : ""}`}
            >
              <input
                id={id}
                type="radio"
                name="prediction-bucket"
                value={bucket}
                checked={selected === bucket}
                onChange={() => onSelect(bucket)}
                className="sr-only"
              />
              <span className="prediction-option__label">{bucket}</span>
              <span className="prediction-option__unit">runs</span>
              <span className="prediction-option__count">
                {count === null ? "" : `${count} pick${count === 1 ? "" : "s"}`}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
