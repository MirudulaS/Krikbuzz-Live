export default function AdminActivity({ message }) {
  if (!message) return null;
  return (
    <section className="card" role="status" aria-live="polite">
      <p className="card-text">{message}</p>
    </section>
  );
}
