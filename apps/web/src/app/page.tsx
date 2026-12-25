import { CATEGORIES } from '@bandingduit/catalogue';
import Link from 'next/link';

export default function Home() {
  return (
    <section className="hero">
      <h1>Compare financial products in Malaysia</h1>
      <ul className="grid tiles">
        {CATEGORIES.map(({ slug, name, many }) => (
          <li key={slug} className="card">
            <h2><Link href={`/${slug}`}>{name}</Link></h2>
            <p>Filter {many} and compare them side by side.</p>
          </li>
        ))}
      </ul>
      <p><Link href="/ask">Ask a question</Link></p>
    </section>
  );
}
