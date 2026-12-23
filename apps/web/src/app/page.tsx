import Link from 'next/link';

export default function Home() {
  return (
    <section className="hero">
      <h1>Find a credit card that fits how you spend</h1>
      <p>Filter demo cards by annual fee, income and rewards, then compare them side by side.</p>
      <Link href="/cards" className="button">Compare credit cards</Link>
    </section>
  );
}
