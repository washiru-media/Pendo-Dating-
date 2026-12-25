
import React, { useEffect, useState } from "react";
import { supabase, supabaseConfigured } from "./lib/supabase";

export default function App() {
  const [mode, setMode] = useState("signup");
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    birthDate: "",
    country: "",
    city: "",
    gender: "",
    bio: "",
    interests: ""
  });

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) loadProfile(data.session.user.id);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, currentSession) => {
        setSession(currentSession);
        if (currentSession) {
          loadProfile(currentSession.user.id);
        } else {
          setProfile(null);
        }
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  async function loadProfile(userId) {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, display_name, bio, gender, country, city, interests, avatar_path, is_active")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      setError(error.message);
      return;
    }

    setProfile(data);
  }

  function updateField(event) {
    setForm(previous => ({
      ...previous,
      [event.target.name]: event.target.value
    }));
  }

  function calculateAge(dateString) {
    const birth = new Date(dateString);
    const today = new Date();

    let age = today.getFullYear() - birth.getFullYear();
    const monthDifference = today.getMonth() - birth.getMonth();

    if (
      monthDifference < 0 ||
      (monthDifference === 0 && today.getDate() < birth.getDate())
    ) {
      age--;
    }

    return age;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      if (!supabaseConfigured) {
        throw new Error("Supabase environment variables are not configured.");
      }

      if (mode === "signup") {
        if (calculateAge(form.birthDate) < 18) {
          throw new Error("Pendo Dating is only available to adults aged 18 and above.");
        }

        const { data, error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: {
            data: {
              display_name: form.name.trim(),
              birth_date: form.birthDate
            },
            emailRedirectTo: window.location.origin
          }
        });

        if (error) throw error;

        if (data.session) {
          setSession(data.session);
          await loadProfile(data.user.id);
          setMessage("Your account has been created successfully.");
        } else {
          setMessage("Registration successful. Please check your email to verify your account.");
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: form.email,
          password: form.password
        });

        if (error) throw error;

        setSession(data.session);
        await loadProfile(data.user.id);
        setMessage("Welcome back!");
      }
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    const payload = {
      display_name: form.name.trim() || profile?.display_name || "",
      bio: form.bio,
      gender: form.gender || null,
      country: form.country,
      city: form.city,
      interests: form.interests
        .split(",")
        .map(item => item.trim())
        .filter(Boolean),
      updated_at: new Date().toISOString()
    };

    try {
      const { error } = await supabase
        .from("profiles")
        .update(payload)
        .eq("id", session.user.id);

      if (error) throw error;

      await loadProfile(session.user.id);
      setMessage("Your profile has been updated.");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setMode("login");
    setMessage("You have signed out.");
  }

  if (!supabaseConfigured) {
    return (
      <main className="app-shell">
        <section className="auth-card">
          <h1>Pendo <span>Dating</span></h1>
          <p>Supabase configuration is required before the application can connect.</p>
          <p>Please configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your deployment environment.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <nav className="navbar">
        <a className="brand" href="/">Pendo<span>Dating</span></a>
        <span className="nav-tagline">Meaningful connections. Worldwide.</span>
      </nav>

      {!session ? (
        <section className="auth-card">
          <div className="eyebrow">A WORLD OF CONNECTIONS</div>
          <h1>{mode === "signup" ? "Find your person." : "Welcome back."}</h1>
          <p className="subtitle">
            {mode === "signup"
              ? "Discover meaningful relationships beyond borders."
              : "Your next meaningful connection could be waiting."}
          </p>

          <div className="auth-tabs">
            <button
              type="button"
              className={mode === "signup" ? "active" : ""}
              onClick={() => { setMode("signup"); setError(""); setMessage(""); }}
            >
              Create account
            </button>
            <button
              type="button"
              className={mode === "login" ? "active" : ""}
              onClick={() => { setMode("login"); setError(""); setMessage(""); }}
            >
              Sign in
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            {mode === "signup" && (
              <>
                <label>Full name</label>
                <input name="name" value={form.name} onChange={updateField} placeholder="Your name" required />

                <label>Date of birth</label>
                <input name="birthDate" type="date" value={form.birthDate} onChange={updateField} required />
                <small>You must be at least 18 years old to join.</small>
              </>
            )}

            <label>Email address</label>
            <input name="email" type="email" value={form.email} onChange={updateField} placeholder="you@example.com" required />

            <label>Password</label>
            <input name="password" type="password" value={form.password} onChange={updateField} placeholder="At least 8 characters" minLength="8" required />

            <button className="primary-button" type="submit" disabled={loading}>
              {loading ? "Please wait..." : mode === "signup" ? "Create my account" : "Sign in"}
            </button>
          </form>

          {error && <p className="error-message">{error}</p>}
          {message && <p className="success-message">{message}</p>}

          <p className="legal-note">
            By continuing, you agree to use Pendo Dating respectfully and responsibly.
            Adults aged 18+ only.
          </p>
        </section>
      ) : (
        <section className="profile-card">
          <div className="eyebrow">YOUR PENDO PROFILE</div>
          <h1>Hello, {profile?.display_name || session.user.email}</h1>
          <p className="subtitle">Let's help people discover the real you.</p>

          <form onSubmit={saveProfile}>
            <label>Display name</label>
            <input name="name" value={form.name || profile?.display_name || ""} onChange={updateField} required />

            <label>Gender</label>
            <select name="gender" value={form.gender || profile?.gender || ""} onChange={updateField}>
              <option value="">Select gender</option>
              <option value="Woman">Woman</option>
              <option value="Man">Man</option>
              <option value="Non-binary">Non-binary</option>
              <option value="Prefer not to say">Prefer not to say</option>
            </select>

            <label>Country</label>
            <input name="country" value={form.country || profile?.country || ""} onChange={updateField} placeholder="Your country" />

            <label>City</label>
            <input name="city" value={form.city || profile?.city || ""} onChange={updateField} placeholder="Your city" />

            <label>About me</label>
            <textarea name="bio" value={form.bio || profile?.bio || ""} onChange={updateField} placeholder="Tell people a little about yourself..." rows="4" />

            <label>Interests</label>
            <input name="interests" value={form.interests || (profile?.interests || []).join(", ")} onChange={updateField} placeholder="Travel, music, business, nature..." />

            <button className="primary-button" type="submit" disabled={loading}>
              {loading ? "Saving..." : "Save my profile"}
            </button>
          </form>

          {error && <p className="error-message">{error}</p>}
          {message && <p className="success-message">{message}</p>}

          <button className="logout-button" onClick={logout}>Sign out</button>
        </section>
      )}

      <footer>© {new Date().getFullYear()} Pendo Dating. Made for meaningful connections.</footer>
    </main>
  );
}

