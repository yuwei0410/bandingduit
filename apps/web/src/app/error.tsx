'use client';

export default function ErrorPage() {
  return (
    <section>
      <h1>One moment</h1>
      <p>The service is waking up. Please try again in a minute.</p>
      <button type="button" onClick={() => window.location.reload()}>Try again</button>
    </section>
  );
}
