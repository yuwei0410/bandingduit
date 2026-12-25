import { CATEGORIES } from '@bandingduit/catalogue';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { Fragment } from 'react';
import { adminRequest, NotAllowedError, SignedOutError, type Viewer } from '@/lib/admin-api';
import type { SignInProblem } from '@/lib/redirect';
import { isCurrent, SESSION_COOKIE, signInReady } from '@/lib/session';

export const maxDuration = 120; // the API can take a minute to wake up

const PROBLEMS: Record<SignInProblem | 'ended', string> = {
  cancelled: 'The sign-in was cancelled on GitHub.',
  expired: 'That sign-in took too long or was started elsewhere. Please try again.',
  github: 'GitHub could not complete the sign-in. Please try again.',
  setup: 'Admin is not set up yet: the website or the service is missing a setting.',
  ended: 'Your session has ended. Please sign in again.',
};

interface Item { slug: string; title: string; visible: boolean }
type ProductItem = Item & { category: string };
interface Content { viewer: Viewer; products: ProductItem[]; guides: Item[] }

async function readContent(): Promise<Content> {
  const data = await adminRequest<{
    viewer: Viewer;
    adminProducts: { visible: boolean; product: { category: string; slug: string; name: string } }[];
    adminGuides: { visible: boolean; guide: { slug: string; title: string } }[];
  }>(`{ viewer { role login }
    adminProducts { visible product { category slug name } }
    adminGuides { visible guide { slug title } } }`);
  return {
    viewer: data.viewer,
    products: data.adminProducts.map(
      ({ visible, product }) => ({ ...product, title: product.name, visible })),
    guides: data.adminGuides.map(({ visible, guide }) => ({ ...guide, visible })),
  };
}

function SignIn({ problem }: { problem?: string }) {
  const ready = signInReady();
  const message = ready.demo ? problem : PROBLEMS.setup;
  return (
    <section>
      <h1>Admin</h1>
      {message && <p className="message bad" role="alert">{message}</p>}
      <p>The owner signs in with GitHub to edit products and guides. Everyone else can look around.</p>
      <div className="row">
        {/* A plain link, as this is not a page. The rule takes it for one of [category]/[slug]. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        {ready.github && <a className="button" href="/api/auth/login">Sign in with GitHub</a>}
        {ready.demo && (
          <form action="/api/auth/demo" method="post">
            <button type="submit">View demo admin</button>
          </form>
        )}
      </div>
    </section>
  );
}

const SignOut = () => (
  <form action="/api/auth/logout" method="post">
    <button type="submit">Sign out</button>
  </form>
);

function List({ path, items }: { path: 'products' | 'guides'; items: Item[] }) {
  return (
    <ul className="admin-list">
      {items.map(({ slug, title, visible }) => (
        <li key={slug}>
          <Link href={`/admin/${path}/${slug}`} prefetch={false}>{title}</Link>
          {!visible && <span className="tag">Hidden</span>}
        </li>
      ))}
    </ul>
  );
}

interface Props { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function AdminPage({ searchParams }: Props) {
  const { problem, saved } = await searchParams;
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!session) {
    const known = typeof problem === 'string' && Object.hasOwn(PROBLEMS, problem);
    return <SignIn problem={known ? PROBLEMS[problem as SignInProblem] : undefined} />;
  }

  let content: Content;
  try {
    content = await readContent();
  } catch (error) {
    if (error instanceof SignedOutError) {
      // A session that is fine here but unknown to the API means their secrets differ.
      return <SignIn problem={(await isCurrent(session)) ? PROBLEMS.setup : PROBLEMS.ended} />;
    }
    if (!(error instanceof NotAllowedError)) throw error;
    const { viewer } = await adminRequest<{ viewer: Viewer }>('{ viewer { role login } }');
    return (
      <section>
        <h1>Admin</h1>
        <p className="message bad">
          The GitHub account {viewer.login} is not on the owner list.
        </p>
        <SignOut />
      </section>
    );
  }

  const { viewer, products, guides } = content;
  const isOwner = viewer.role === 'OWNER';
  const savedItem = [...products, ...guides].find(({ slug }) => slug === saved);
  return (
    <section>
      <h1>Admin</h1>
      {savedItem && (
        <p className="message" role="status">
          Saved: {savedItem.title}. The website shows the change after a refresh or two.
        </p>
      )}
      {!isOwner && (
        <p className="message">Demo admin: you can look, but not change anything.</p>
      )}
      <div className="row">
        <span>Signed in as {isOwner ? viewer.login : 'demo'}</span>
        <SignOut />
      </div>
      <p><Link href="/admin/requests" prefetch={false}>Callback requests</Link></p>
      {CATEGORIES.map(({ slug, name, one }) => (
        <Fragment key={slug}>
          <h2>{name}</h2>
          {isOwner && (
            <Link className="button" href={`/admin/new-product/${slug}`}>Add {one}</Link>
          )}
          <List path="products" items={products.filter(({ category }) => category === slug)} />
        </Fragment>
      ))}
      <h2>Guides</h2>
      {isOwner && <Link className="button" href="/admin/new-guide">Add guide</Link>}
      <List path="guides" items={guides} />
    </section>
  );
}
