import { Suspense } from "react";
import Logo from "../logo";
import styles from "../page.module.css";

// Reads the URL at request time, so it sits inside Suspense and the rest of
// the page can be built ahead of time.
async function WrongPassword({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { error } = await searchParams;
  if (error === "locked")
    return <p className={styles.bad}>Too many failed attempts. Try again in 15 minutes.</p>;
  return error ? <p className={styles.bad}>Wrong password, try again.</p> : null;
}

export default function Login({ searchParams }: PageProps<"/login">) {
  return (
    <main className={styles.main} style={{ maxWidth: 420 }}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <Logo />
          <h1>Sign in</h1>
        </div>
        <p>Your name is saved on every variant you approve.</p>
      </header>
      <form method="post" action="/api/login" className={styles.form}>
        <label>
          Name
          <input name="name" required maxLength={60} autoComplete="name" />
        </label>
        <label>
          Team password
          <input name="password" type="password" required autoComplete="current-password" />
        </label>
        <Suspense>
          <WrongPassword searchParams={searchParams} />
        </Suspense>
        <button className={styles.primary} type="submit">
          Sign in
        </button>
      </form>
    </main>
  );
}
