import React, { useEffect, useState } from "react";
import { supabase, supabaseConfigured } from "./lib/supabase";

const PHOTO_BUCKET = "profile-photos";
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function App() {
  const [mode, setMode] = useState("signup");
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");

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

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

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

  function handlePhotoSelection(event) {
    setError("");
    setMessage("");

    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      setPhotoFile(null);
      setPhotoPreview("");
      setError("Please choose a JPG, PNG or WEBP image.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_PHOTO_SIZE) {
      setPhotoFile(null);
      setPhotoPreview("");
      setError("Your profile photo must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }

    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  }

  function getProfilePhotoUrl(path) {
    if (!path) return "";
    if (path.startsWith("http://") || path.startsWith("https://")) return path;

    const { data } = supabase.storage
      .from(PHOTO_BUCKET)
      .getPublicUrl(path);

    return data.publicUrl;
  }

  async function uploadProfilePhoto() {
    if (!session?.user?.id || !photoFile) {
      setError("Choose a photo before uploading.");
      return;
    }

    setPhotoLoading(true);
    setError("");
    setMessage("");

    const extension = photoFile.name.split(".").pop()?.toLowerCase() || "jpg";
    const safeExtension = ["jpg", "jpeg", "png", "webp"].includes(extension)
      ? extension
      : "jpg";
    const filePath = `${session.user.id}/${crypto.randomUUID()}.${safeExtension}`;

    try {
      const { error: uploadError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(filePath, photoFile, {
          cacheControl: "3600",
          upsert: false,
          contentType: photoFile.type
        });

      if (uploadError) throw uploadError;

      const previousPath = profile?.avatar_path || null;
      const { data: updatedProfile, error: updateError } = await supabase
        .from("profiles")
        .update({
          avatar_path: filePath,
          updated_at: new Date().toISOString()
        })
        .eq("id", session.user.id)
        .select("id, display_name, bio, gender, country, city, interests, avatar_path, is_active")
        .single();

      if (updateError) {
        await supabase.storage.from(PHOTO_BUCKET).remove([filePath]);
        throw updateError;
      }

      setProfile(updatedProfile);
      setPhotoFile(null);
      setPhotoPreview("");
      setMessage("Your profile photo has been uploaded.");

      if (previousPath && !previousPath.startsWith("http")) {
        await supabase.storage.from(PHOTO_BUCKET).remove([previousPath]);
      }
    } catch (err) {
      setError(err.message || "Your photo could not be uploaded.");
    } finally {
      setPhotoLoading(false);
    }
  }

  async function removeProfilePhoto() {
    if (!session?.user?.id || !profile?.avatar_path) return;

    setPhotoLoading(true);
    setError("");
    setMessage("");

    const previousPath = profile.avatar_path;

    try {
      const { data: updatedProfile, error: updateError } = await supabase
        .from("profiles")
        .update({
          avatar_path: null,
          updated_at: new Date().toISOString()
        })
        .eq("id", session.user.id)
        .select("id, display_name, bio, gender, country, city, interests, avatar_path, is_active")
        .single();

      if (updateError) throw updateError;

      setProfile(updatedProfile);

      if (!previousPath.startsWith("http")) {
        const { error: deleteError } = await supabase.storage
          .from(PHOTO_BUCKET)
          .remove([previousPath]);

        if (deleteError) {
          setMessage("Your profile photo was removed from your profile, but its stored file could not be deleted.");
        } else {
          setMessage("Your profile photo has been removed.");
        }
      } else {
        setMessage("Your profile photo has been removed.");
      }
    } catch (err) {
      setError(err.message || "Your profile photo could not be removed.");
    } finally {
      setPhotoLoading(false);
    }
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
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview("");
    setPhotoFile(null);
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setMode("login");
    setMessage("You have signed out.");
  }

  const currentPhoto = photoPreview || getProfilePhotoUrl(profile?.avatar_path);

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

          <section
            aria-label="Profile photo"
            style={{
              margin: "24px 0",
              padding: "22px",
              border: "1px solid rgba(190, 150, 105, 0.3)",
              borderRadius: "18px",
              background: "rgba(255,255,255,0.04)",
              textAlign: "center"
            }}
          >
            <h2 style={{ margin: "0 0 14px", fontFamily: "inherit", fontSize: "1.15rem" }}>
              Your profile photo
            </h2>

            {currentPhoto ? (
              <img
                src={currentPhoto}
                alt="Your profile"
                style={{
                  width: "150px",
                  height: "150px",
                  objectFit: "cover",
                  borderRadius: "50%",
                  display: "block",
                  margin: "0 auto 14px",
                  border: "3px solid #c9a46a"
                }}
              />
            ) : (
              <div
                aria-label="No profile photo selected"
                style={{
                  width: "150px",
                  height: "150px",
                  borderRadius: "50%",
                  margin: "0 auto 14px",
                  display: "grid",
                  placeItems: "center",
                  background: "rgba(201,164,106,0.12)",
                  border: "2px dashed #c9a46a",
                  color: "inherit",
                  fontSize: "3rem"
                }}
              >
                ♡
              </div>
            )}

            <p style={{ margin: "0 0 14px", opacity: 0.8, fontSize: "0.9rem" }}>
              Use a clear photo of yourself. JPG, PNG or WEBP, maximum 5 MB.
            </p>

            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoSelection}
              disabled={photoLoading}
              aria-label="Choose a profile photo"
              style={{ display: "block", maxWidth: "100%", margin: "0 auto 14px" }}
            />

            {photoFile && (
              <button
                className="primary-button"
                type="button"
                onClick={uploadProfilePhoto}
                disabled={photoLoading}
                style={{ marginBottom: "10px" }}
              >
                {photoLoading ? "Uploading..." : "Upload profile photo"}
              </button>
            )}

            {profile?.avatar_path && !photoFile && (
              <button
                className="logout-button"
                type="button"
                onClick={removeProfilePhoto}
                disabled={photoLoading}
              >
                {photoLoading ? "Please wait..." : "Remove profile photo"}
              </button>
            )}
          </section>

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
