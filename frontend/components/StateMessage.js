export default function StateMessage({ heading, body, children }) {
  return (
    <div className="state-message">
      <h2>{heading}</h2>
      <p>{body}</p>
      {children}
    </div>
  );
}
