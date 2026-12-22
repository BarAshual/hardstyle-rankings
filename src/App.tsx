import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { AuthProvider, useAuth } from "./auth";
import {
  friendlyError,
  nicknameError,
  uuidPattern,
  type API,
  type Home,
  type Invitation,
} from "./api";

const Rating = lazy(() =>
  import("./Rating").then((module) => ({ default: module.Rating })),
);
const MyPicks = lazy(() =>
  import("./MyPicks").then((module) => ({ default: module.MyPicks })),
);
const SeasonAdmin = lazy(() =>
  import("./SeasonAdmin").then((module) => ({ default: module.SeasonAdmin })),
);
const Reveal = lazy(() => import("./Reveal").then((module) => ({ default: module.Reveal })));

const pendingKey = "hardstyle.pending-invitation";
function pendingInvite() {
  try {
    const token = sessionStorage.getItem(pendingKey);
    return token && uuidPattern.test(token) ? token : null;
  } catch {
    return null;
  }
}
function clearInvite() {
  try {
    sessionStorage.removeItem(pendingKey);
  } catch {
    /* Navigation still succeeds with storage disabled. */
  }
}
function Loading() {
  return (
    <p role="status" className="loading">
      Finding your frequency…
    </p>
  );
}
function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="notice">
      {children}
    </p>
  );
}
function SignIn({ token }: { token?: string }) {
  const { api, failed } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function start() {
    setBusy(true);
    setError("");
    try {
      if (token) sessionStorage.setItem(pendingKey, token);
      await api.signIn();
    } catch {
      setError("Google sign-in couldn’t start. Please try again.");
      setBusy(false);
    }
  }
  return (
    <section className="intro">
      <p className="eyebrow">Your crew. Your sound.</p>
      <h1>
        A year of
        <br />
        harder music.
      </h1>
      <p className="lead">
        The tracks that stayed with you.
        <br />
        The ranking only your crew can make.
      </p>
      <div className="entry-card">
        <h2>{token ? "You’re on the list." : "Your season starts here."}</h2>
        <p>Sign in with the Google account that received your invitation.</p>
        {failed && (
          <Notice>
            We couldn’t restore your session. Sign in again to continue.
          </Notice>
        )}
        {error && <Notice>{error}</Notice>}
        <button className="primary" onClick={start} disabled={busy}>
          {busy ? "Opening Google…" : "Continue with Google"}
          <span aria-hidden="true">↗</span>
        </button>
        <p className="fine">Invite only. Your votes stay private.</p>
      </div>
    </section>
  );
}
function RequireAuth({ children }: { children: ReactNode }) {
  const { identity, loading } = useAuth();
  const { token } = useParams();
  if (loading) return <Loading />;
  if (!identity)
    return (
      <SignIn token={token && uuidPattern.test(token) ? token : undefined} />
    );
  return children;
}
function Callback() {
  const { api, setIdentity } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const query = new URLSearchParams(location.search);
    const code = query.get("code");
    if (query.has("error") || !code) {
      setError(
        "Google sign-in was cancelled or the sign-in link has expired. Please try again.",
      );
      window.history.replaceState(window.history.state, "", "/auth/callback");
      return;
    }
    api
      .complete(code)
      .then((identity) => {
        if (!active) return;
        setIdentity(identity);
        const token = pendingInvite();
        navigate(token ? `/invite/${token}` : "/", { replace: true });
      })
      .catch(() => {
        if (active) {
          setError(
            "We couldn’t finish Google sign-in. Please sign in again in this browser.",
          );
          window.history.replaceState(
            window.history.state,
            "",
            "/auth/callback",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [api, location.search, navigate, setIdentity]);
  return error ? (
    <>
      <Notice>{error}</Notice>
      <Link
        className="button"
        to={pendingInvite() ? `/invite/${pendingInvite()}` : "/"}
      >
        Back to sign in
      </Link>
    </>
  ) : (
    <Loading />
  );
}
function Invite() {
  const { token = "" } = useParams();
  const { api, identity } = useAuth();
  const navigate = useNavigate();
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const submitting = useRef(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setInvitation(null);
    if (!uuidPattern.test(token)) {
      setError(
        "This invitation link is invalid. Ask your season admin for a new link.",
      );
      setLoading(false);
      return;
    }
    api
      .inspect(token)
      .then((data) => {
        if (!active) return;
        if (data.nickname !== null) {
          clearInvite();
          navigate(`/seasons/${data.season_id}`, { replace: true });
          return;
        }
        setInvitation(data);
      })
      .catch((error) => {
        if (active) setError(friendlyError(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, token, identity?.id, navigate, attempt]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const validation = nicknameError(nickname);
    if (validation) {
      setError(validation);
      return;
    }
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const seasonId = await api.accept(token, nickname.trim());
      clearInvite();
      navigate(`/seasons/${seasonId}`, { replace: true });
    } catch (error) {
      setError(friendlyError(error));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  if (loading) return <Loading />;
  if (!invitation)
    return (
      <section>
        <h1>Invitation unavailable</h1>
        <Notice>{error}</Notice>
        <p>
          Use the Google account that received your invitation, or ask your
          admin to check the link.
        </p>
        <button onClick={() => setAttempt(attempt + 1)}>Try again</button>
        <Link className="text-link" to="/" onClick={clearInvite}>
          Your seasons
        </Link>
      </section>
    );
  return (
    <section className="onboarding">
      <p className="eyebrow">{invitation.season_name}</p>
      <h1>
        Choose your <br />
        rave name.
      </h1>
      <p className="lead">What should your crew call you?</p>
      <form onSubmit={submit} noValidate>
        <label htmlFor="nickname">Rave name</label>
        <input
          id="nickname"
          autoComplete="nickname"
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          aria-describedby="nickname-help"
          aria-invalid={!!error}
          disabled={busy}
        />
        <p id="nickname-help" className="fine">
          1–80 characters. Keep it you.
        </p>
        {error && <Notice>{error}</Notice>}
        <button className="primary" disabled={busy} type="submit">
          {busy ? "Joining your season…" : "Continue"}
          <span aria-hidden="true">→</span>
        </button>
      </form>
    </section>
  );
}
function Landing() {
  const { api, identity } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState<"loading" | "empty" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setState("loading");
    const token = pendingInvite();
    if (token) {
      navigate(`/invite/${token}`, { replace: true });
      return;
    }
    api
      .memberships(identity!.id)
      .then((rows) => {
        if (!active) return;
        if (rows.length)
          navigate(`/seasons/${rows[0].season_id}`, { replace: true });
        else setState("empty");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
  }, [api, identity, navigate, attempt]);
  if (state === "loading") return <Loading />;
  return (
    <section>
      <p className="eyebrow">You’re signed in</p>
      <h1>{state === "empty" ? "Find your crew." : "Let’s try again."}</h1>
      <p>
        {state === "empty"
          ? "Open the invitation link from your season admin to join. Signing in alone doesn’t give access to a season."
          : "We couldn’t load your season. Please try again."}
      </p>
      <button
        onClick={() => {
          clearInvite();
          setAttempt(attempt + 1);
        }}
      >
        Check again
      </button>
    </section>
  );
}
function SeasonHome() {
  const { seasonId = "" } = useParams();
  const { identity } = useAuth();
  return (
    <SeasonHomeSession
      key={`${identity!.id}:${seasonId}`}
      seasonId={seasonId}
    />
  );
}
function SeasonHomeSession({ seasonId }: { seasonId: string }) {
  const { api, identity } = useAuth();
  const [home, setHome] = useState<Home | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error" | "missing">(
    "loading",
  );
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setState("loading");
    if (!uuidPattern.test(seasonId)) {
      setState("missing");
      return;
    }
    api
      .home(seasonId, identity!.id)
      .then((data) => {
        if (active) {
          setHome(data);
          setState(data ? "ready" : "missing");
        }
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
  }, [api, identity, seasonId, attempt]);
  if (state === "loading") return <Loading />;
  if (state !== "ready" || !home)
    return (
      <section>
        <h1>Season unavailable</h1>
        <Notice>
          {state === "missing"
            ? "This season isn’t available to your account."
            : "We couldn’t load your progress. Please try again."}
        </Notice>
        <button onClick={() => setAttempt(attempt + 1)}>Try again</button>
        <Link to="/" className="text-link" onClick={clearInvite}>
          Your seasons
        </Link>
      </section>
    );
  const { season, nickname, progress } = home;
  const status = {
    SETUP: "Getting ready",
    VOTING: "Voting is open",
    LOCKED: "Voting is closed",
    REVEAL: "The results are in",
  }[season.state];
  return (
    <section className="home">
      <p className="eyebrow">{season.name}</p>
      <h1>
        Welcome, <br />
        <span>{nickname}.</span>
      </h1>
      <p className="status">
        <span aria-hidden="true" />
        {status}
      </p>
      <nav className="home-actions" aria-label="Season actions">
        {season.state === "LOCKED" ? <div className="home-action home-action-waiting" role="status">
          <span className="home-action-copy"><strong>Voting is closed</strong><span className="home-action-help">The results are on their way. Check back after the reveal.</span></span>
        </div> : <Link
          className={`home-action ${season.state === "REVEAL" ? "home-action-results" : "home-action-rating"}`}
          to={season.state === "REVEAL" ? `/seasons/${seasonId}/results` : `/seasons/${seasonId}/rate`}
          aria-labelledby="home-rating-label"
          aria-describedby="home-rating-help"
        >
          {season.state === "REVEAL" ? <span className="results-spark" aria-hidden="true">✦</span> : <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4" />
          </svg>}
          <span className="home-action-copy">
            <strong id="home-rating-label">
              {season.state === "REVEAL" ? "Explore Results" : season.state === "VOTING" ? "Rate tracks" : "Rating status"}
            </strong>
            <span id="home-rating-help" className="home-action-help">
              {season.state === "REVEAL"
                ? "Discover the biggest tracks, replay the show and explore your Hardstyle journey."
                : season.state === "VOTING"
                ? progress.unrated
                  ? `${progress.unrated} ${progress.unrated === 1 ? "track" : "tracks"} left`
                  : "You’re caught up"
                : season.state === "SETUP"
                  ? "Voting hasn’t opened"
                  : "Voting is closed"}
            </span>
          </span>
        </Link>}
        <Link
          className="home-action"
          to={`/seasons/${seasonId}/my-picks`}
          aria-labelledby="home-picks-label"
          aria-describedby="home-picks-help"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M3 5h10M3 10h8M3 15h8M17 18V7l4-1v4l-4 1" />
            <circle cx="15" cy="18" r="2" />
          </svg>
          <span className="home-action-copy">
            <strong id="home-picks-label">My Picks</strong>
            <span id="home-picks-help" className="home-action-help">
              {season.state === "VOTING"
                ? "View & edit votes"
                : "View your votes"}
            </span>
          </span>
        </Link>
      </nav>
      {home.role === "admin" && (
        <Link className="admin-entry" to={`/seasons/${seasonId}/admin`}>
          Season admin <span aria-hidden="true">→</span>
        </Link>
      )}
      <div className="progress-card">
        <p className="eyebrow">Your progress</p>
        <div className="home-progress-summary">
          <p className="track-total">
            <strong>{progress.rated}</strong>
            <span> / {progress.active_tracks}</span>
          </p>
          <p>tracks rated</p>
        </div>
        <progress
          aria-label="Tracks rated"
          value={progress.rated}
          max={Math.max(1, progress.active_tracks)}
        />
        <p className="fine">
          {progress.unrated} {progress.unrated === 1 ? "track" : "tracks"}{" "}
          waiting for your take
        </p>
        <div className="super-likes">
          <span aria-hidden="true">✦</span>
          <div>
            <strong>
              {progress.super_likes_available} Super Likes available
            </strong>
            <p>{progress.super_likes_used} used this season</p>
          </div>
        </div>
      </div>
      <p className="footnote">
        {season.state === "REVEAL" ? "The Group Show, Full Results and My Results are ready for this season." : "The group’s preferences stay private until reveal."}
      </p>
    </section>
  );
}
function Shell() {
  const { api, identity, setIdentity } = useAuth();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function signOut() {
    setBusy(true);
    setError("");
    try {
      await api.signOut();
      clearInvite();
      setIdentity(null);
    } catch {
      setError("We couldn’t sign you out. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="app">
      <header>
        <Link to="/" className="wordmark" aria-label="Hardstyle Rankings home">
          HS<span>/</span>26
        </Link>
        {identity && (
          <button className="sign-out" onClick={signOut} disabled={busy}>
            {busy ? "Signing out…" : "Sign out / switch account"}
          </button>
        )}
      </header>
      <main>
        {error && <Notice>{error}</Notice>}
        <Routes>
          <Route path="/seasons/:seasonId/results" element={<RequireAuth><Suspense fallback={<Loading />}><Reveal /></Suspense></RequireAuth>} />
          <Route path="/seasons/:seasonId/rehearsal" element={<RequireAuth><Suspense fallback={<Loading />}><Reveal rehearsal /></Suspense></RequireAuth>} />
          <Route
            path="/seasons/:seasonId/admin"
            element={
              <RequireAuth>
                <Suspense fallback={<Loading />}>
                  <SeasonAdmin />
                </Suspense>
              </RequireAuth>
            }
          />
          <Route path="/auth/callback" element={<Callback />} />
          <Route
            path="/invite/:token"
            element={
              <RequireAuth>
                <Invite key={identity?.id} />
              </RequireAuth>
            }
          />
          <Route
            path="/seasons/:seasonId/my-picks"
            element={
              <RequireAuth>
                <Suspense fallback={<Loading />}>
                  <MyPicks />
                </Suspense>
              </RequireAuth>
            }
          />
          <Route
            path="/seasons/:seasonId/rate"
            element={
              <RequireAuth>
                <Suspense fallback={<Loading />}>
                  <Rating />
                </Suspense>
              </RequireAuth>
            }
          />
          <Route
            path="/seasons/:seasonId"
            element={
              <RequireAuth>
                <SeasonHome key={identity?.id} />
              </RequireAuth>
            }
          />
          <Route
            path="/"
            element={
              <RequireAuth>
                <Landing key={identity?.id} />
              </RequireAuth>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer>
        HARDSTYLE RANKINGS <span>FOR THE CREW.</span>
      </footer>
    </div>
  );
}
export function App({ api }: { api: API }) {
  return (
    <AuthProvider api={api}>
      <Shell />
    </AuthProvider>
  );
}
