"use client";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { profileSchema, type ApplicationDetail } from "@/contracts";
import { api } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog";
import { FormField, profileFields } from "@/components/ui/form-field";
import type { z } from "zod";
type Profile = z.output<typeof profileSchema>;
export function AdminProfileEditor({ member }: { member: ApplicationDetail }) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <>
      <button className="btn btn-ghost" onClick={() => setEditing(true)}>
        Edit profile
      </button>
      {saved && (
        <p role="status" className="inline-success">
          Profile saved. Regenerate issued documents below to apply the updated
          details, then review and resend them.
        </p>
      )}
      {editing && (
        <ProfileEditor
          member={member}
          close={() => setEditing(false)}
          saved={() => {
            setEditing(false);
            setSaved(true);
          }}
        />
      )}
    </>
  );
}
function ProfileEditor({
  member,
  close,
  saved,
}: {
  member: ApplicationDetail;
  close: () => void;
  saved: () => void;
}) {
  const client = useQueryClient();
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      [...profileFields.map((field) => field.name), "message"].map((key) => [
        key,
        String(member[key as keyof ApplicationDetail] || ""),
      ]),
    ),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmed, setConfirmed] = useState<Profile | null>(null);
  const mutation = useMutation({
    mutationFn: () =>
      api(`/admin/applications/${member.id}/profile`, {
        method: "PATCH",
        body: JSON.stringify(confirmed),
      }),
    onSuccess: async () => {
      await Promise.all(
        ["applications", "designations", "certificates", "member"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      saved();
    },
  });
  const changes = confirmed
    ? Object.entries(confirmed).filter(
        ([key, value]) =>
          value !== String(member[key as keyof ApplicationDetail] || ""),
      )
    : [];
  return (
    <Dialog
      title={`Edit ${member.name}'s profile`}
      onClose={() => {
        if (!mutation.isPending) close();
      }}
      wide
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const parsed = profileSchema.safeParse(draft);
          if (!parsed.success) {
            setErrors(
              Object.fromEntries(
                parsed.error.issues.map((issue) => [
                  String(issue.path[0]),
                  issue.message,
                ]),
              ),
            );
            return;
          }
          setErrors({});
          mutation.reset();
          setConfirmed(parsed.data);
        }}
      >
        <div className="dialog-body admin-profile-editor">
          <p className="workspace-note">
            Update the member's information. Email changes also update their
            sign-in address. Issued documents are updated separately using
            Regenerate docs.
          </p>
          <div className="profile-edit-grid">
            {profileFields.map((field) => (
              <FormField
                key={field.name}
                id={`admin-profile-${field.name}`}
                label={field.label}
                required={
                  !["passport", "barLicense", "parentBar"].includes(field.name)
                }
                error={errors[field.name]}
              >
                <input
                  id={`admin-profile-${field.name}`}
                  type={field.type}
                  value={draft[field.name]}
                  aria-invalid={!!errors[field.name]}
                  aria-describedby={
                    errors[field.name]
                      ? `admin-profile-${field.name}-error`
                      : undefined
                  }
                  onChange={(event) =>
                    setDraft({ ...draft, [field.name]: event.target.value })
                  }
                />
              </FormField>
            ))}
          </div>
          <FormField
            id="admin-profile-message"
            label="Message"
            required={false}
            error={errors.message}
          >
            <textarea
              id="admin-profile-message"
              rows={4}
              value={draft.message}
              onChange={(event) =>
                setDraft({ ...draft, message: event.target.value })
              }
            />
          </FormField>
        </div>
        <div className="dialog-footer">
          <button type="button" className="btn btn-ghost" onClick={close}>
            Cancel
          </button>
          <button className="btn btn-gold" type="submit">
            Review changes
          </button>
        </div>
      </form>
      {confirmed && (
        <Dialog
          title="Save profile changes?"
          onClose={() => {
            if (!mutation.isPending) setConfirmed(null);
          }}
        >
          <div className="dialog-body">
            <p>
              Confirm these changes for <strong>{member.name}</strong>.
            </p>
            <dl className="profile-change-list">
              {changes.map(([key, value]) => (
                <div key={key}>
                  <dt>
                    {profileFields.find((field) => field.name === key)?.label ||
                      "Message"}
                  </dt>
                  <dd>
                    <span className="table-secondary">
                      {String(
                        member[key as keyof ApplicationDetail] ||
                          "Not provided",
                      )}
                    </span>
                    <span aria-hidden="true"> to </span>
                    {value || "Not provided"}
                  </dd>
                </div>
              ))}
            </dl>
            {!changes.length && <p>No information has changed.</p>}
            {mutation.error && (
              <p className="field-error" role="alert">
                {mutation.error.message}
              </p>
            )}
          </div>
          <div className="dialog-footer">
            <button
              className="btn btn-ghost"
              disabled={mutation.isPending}
              onClick={() => setConfirmed(null)}
            >
              Back to editing
            </button>
            <button
              className="btn btn-gold"
              disabled={mutation.isPending || !changes.length}
              onClick={() => mutation.mutate()}
            >
              {mutation.isPending ? "Saving..." : "Confirm and save"}
            </button>
          </div>
        </Dialog>
      )}
    </Dialog>
  );
}
