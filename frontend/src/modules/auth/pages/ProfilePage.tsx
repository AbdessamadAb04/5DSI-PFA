import { FormEvent, useEffect, useState } from "react";
import { useSession } from "@/shared/session/SessionContext";
import { apiClient } from "@/shared/services/api-client";

type UserProfile = {
  id: string;
  email: string;
  name: string | null;
};

export function ProfilePage() {
  const { email: sessionEmail, name: sessionName, updateProfile } = useSession();
  const [name, setName] = useState(sessionName ?? "");
  const [email, setEmail] = useState(sessionEmail ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setName(sessionName ?? "");
    setEmail(sessionEmail ?? "");
  }, [sessionEmail, sessionName]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (Boolean(currentPassword) !== Boolean(newPassword)) {
      setError("Enter both your current and new password to change your password.");
      return;
    }

    setBusy(true);
    try {
      const payload: Record<string, string | null> = {
        name: name.trim() || null,
        email: email.trim()
      };
      if (currentPassword && newPassword) {
        payload.current_password = currentPassword;
        payload.new_password = newPassword;
      }

      const updated = await apiClient.patch<UserProfile>("/auth/me", payload);
      updateProfile({ name: updated.name, email: updated.email });
      setName(updated.name ?? "");
      setEmail(updated.email);
      setCurrentPassword("");
      setNewPassword("");
      setNotice("Your profile has been updated.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update your profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="page-card profile-page" aria-labelledby="profile-title">
      <p className="eyebrow">Account settings</p>
      <h2 id="profile-title">Your profile</h2>
      <p className="profile-description">Update your account details and password.</p>

      <form className="auth-form profile-form" onSubmit={(event) => void handleSubmit(event)}>
        <label>
          Display name
          <input
            autoComplete="name"
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          Email
          <input
            autoComplete="email"
            name="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>

        <fieldset className="profile-password-fields">
          <legend>Change password</legend>
          <p>Leave both fields blank to keep your current password.</p>
          <label>
            Current password
            <input
              autoComplete="current-password"
              name="current-password"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </label>
          <label>
            New password
            <input
              autoComplete="new-password"
              name="new-password"
              type="password"
              minLength={8}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </label>
        </fieldset>

        {error ? <p className="auth-error" role="alert">{error}</p> : null}
        {notice ? <p className="profile-success" role="status">{notice}</p> : null}
        <button className="button button-primary auth-submit" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save profile"}
        </button>
      </form>
    </section>
  );
}
