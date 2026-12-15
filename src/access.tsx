import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  UserRound,
  Stethoscope,
  HeartHandshake,
  ChartColumn,
  UserRoundPlus,
  LoaderCircle,
} from "lucide-react";
import { auth, config } from "./api";
import { Brand } from "./auth";
import { useForm } from "react-hook-form";
export function Access({ done }: { done: () => void }) {
  const { pathname, search } = useLocation();
  const [message, say] = useState(""),
    [busy, set] = useState(false);
  const { register, handleSubmit } = useForm<{
    email: string;
    password: string;
  }>();
  const reset = pathname === "/reset",
    signup = pathname === "/register",
    forgot = pathname === "/forgot";
  const title = signup
    ? "Create your account"
    : forgot
      ? "Recover your account"
      : reset
        ? "Choose a new password"
        : "Welcome back";
  const redirectTo = location.origin + "/";
  async function submit(task: () => Promise<void>) {
    set(true);
    say("");
    try {
      await task();
    } catch (e) {
      say(
        e instanceof Error ? e.message : "Unable to connect. Please try again.",
      );
    } finally {
      set(false);
    }
  }
  return (
    <div className="access">
      <div className="sideArt">
        <Link to="/">
          <Brand />
        </Link>
        <img src="/companion.webp" alt="" />
        <h2>Care you can see and hear.</h2>
      </div>
      <div className="gateway">
        <Link to="/">
          <ArrowLeft size={16} /> Home
        </Link>
        <h1>{title}</h1>
        <>
          {!reset && !forgot && (
            <>
              <button
                disabled={busy || !auth}
                className="google"
                onClick={() =>
                  submit(async () => {
                    const { error } = await auth!.signInWithOAuth({
                      provider: "google",
                      options: { redirectTo },
                    });
                    if (error) throw error;
                  })
                }
              >
                <svg width="20" viewBox="0 0 18 18" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M17.64 9.205q0-.957-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.715v2.258h2.91c1.704-1.568 2.682-3.877 2.682-6.613Z"
                  />
                  <path
                    fill="#34A853"
                    d="M9 18c2.43 0 4.468-.806 5.957-2.182l-2.91-2.258c-.806.54-1.837.859-3.047.859-2.344 0-4.328-1.583-5.036-3.711H.957v2.332A9 9 0 0 0 9 18Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M3.964 10.708A5.41 5.41 0 0 1 3.682 9q0-.896.282-1.708V4.96H.957A9 9 0 0 0 0 9q0 2.177.957 4.04Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M9 3.58c1.321 0 2.508.454 3.44 1.346l2.581-2.581C13.463.892 11.425 0 9 0A9 9 0 0 0 .957 4.96l3.007 2.332C4.672 5.164 6.656 3.58 9 3.58Z"
                  />
                </svg>
                Continue with Google
              </button>
              <small>or use email</small>
            </>
          )}
          <form
            onSubmit={handleSubmit((data) =>
              submit(async () => {
                if (!auth) return;
                const { error } = reset
                  ? await auth.updateUser({ password: data.password })
                  : signup
                    ? await auth.signUp({
                        ...data,
                        options: { emailRedirectTo: redirectTo },
                      })
                    : forgot
                      ? await auth.resetPasswordForEmail(data.email, {
                          redirectTo: redirectTo + "reset",
                        })
                      : await auth.signInWithPassword(data);
                if (error) throw error;
                if (!forgot && (await auth.getSession()).data.session) done();
                else say("Check your email for the next step.");
              }),
            )}
          >
            <fieldset disabled={!auth || busy}>
              {!reset && (
                <label>
                  Email address
                  <input
                    required
                    type="email"
                    autoComplete="email"
                    {...register("email")}
                  />
                </label>
              )}
              {!forgot && (
                <label>
                  Password
                  <input
                    required
                    type="password"
                    minLength={8}
                    autoComplete={
                      signup || reset ? "new-password" : "current-password"
                    }
                    {...register("password")}
                  />
                </label>
              )}
              {!signup && !forgot && !reset && (
                <Link to="/forgot">Forgot password?</Link>
              )}
              <button>
                {busy && <LoaderCircle className="animate-spin" />}
                {signup
                  ? "Create account"
                  : reset
                    ? "Save password"
                    : forgot
                      ? "Send reset link"
                      : "Sign in"}
              </button>
            </fieldset>
          </form>
          <p role="status">{message}</p>
          <Link to={signup || forgot || reset ? "/login" : "/register"}>
            {signup || forgot || reset
              ? "Back to sign in"
              : "Create an account"}
          </Link>
        </>
      </div>
    </div>
  );
}
