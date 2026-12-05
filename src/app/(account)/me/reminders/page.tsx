"use client";

import React, { useState } from "react";
import { Bell, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import type { FarmerReminder } from "@/types/domain";
import { formatDateShort } from "@/lib/utils/format";
import { Button, Card, EmptyState, Input, SelectNative } from "@/components/ui/primitives";

export default function RemindersPage() {
  const locale = useAppStore((s) => s.locale);
  const reminders = useAppStore((s) => s.reminders);
  const addReminder = useAppStore((s) => s.addReminder);
  const toggleReminderCompleted = useAppStore((s) => s.toggleReminderCompleted);
  const deleteReminder = useAppStore((s) => s.deleteReminder);
  const pushToast = useAppStore((s) => s.pushToast);

  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10)
  );
  const [type, setType] = useState<FarmerReminder["type"]>("DEADLINE");
  const [channel, setChannel] = useState<FarmerReminder["channel"]>("IN_APP");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addReminder({
      title: title.trim(),
      dueDate,
      type,
      channel,
      completed: false,
    });
    setTitle("");
    pushToast({ title: "Reminder created", variant: "success" });
  };

  const upcoming = reminders.filter((r) => !r.completed);
  const completed = reminders.filter((r) => r.completed);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
          Reminders & Deadlines
        </h1>
        <p className="text-sm text-ink-muted mt-1">
          Create reminders for document collection, scheme cut-offs, and application follow-ups (In-app & SMS opt-in in Phase 1).
        </p>
      </div>

      {/* Create Reminder Form */}
      <Card className="p-5 space-y-4">
        <h2 className="font-bold text-lg text-ink flex items-center gap-2">
          <Plus className="w-5 h-5 text-brand-teal" />
          Add New Reminder
        </h2>
        <form onSubmit={handleAdd} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div className="lg:col-span-2">
            <label htmlFor="rem-title" className="block text-xs font-bold mb-1">
              Reminder Title
            </label>
            <Input
              id="rem-title"
              required
              placeholder="e.g. Visit Talathi for updated 7/12 extract"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="rem-date" className="block text-xs font-bold mb-1">
              Due Date
            </label>
            <Input
              id="rem-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="rem-type" className="block text-xs font-bold mb-1">
              Type & Channel
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <SelectNative
                id="rem-type"
                value={type}
                onChange={(e) => setType(e.target.value as FarmerReminder["type"])}
              >
                <option value="DEADLINE">Deadline</option>
                <option value="DOCUMENT">Document</option>
                <option value="FOLLOW_UP">Follow-up</option>
                <option value="RENEWAL">Renewal</option>
              </SelectNative>
              <SelectNative
                aria-label="Channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value as FarmerReminder["channel"])}
              >
                <option value="IN_APP">In-App</option>
                <option value="SMS">SMS</option>
              </SelectNative>
            </div>
          </div>
          <Button type="submit" variant="primary">
            Add Reminder
          </Button>
        </form>
      </Card>

      {/* Upcoming List */}
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold text-ink flex items-center gap-2">
          <Bell className="w-5 h-5 text-brand-teal" />
          Upcoming ({upcoming.length})
        </h2>

        {upcoming.length === 0 ? (
          <EmptyState
            title="All caught up!"
            body="You have no pending reminders. Add one above for upcoming deadlines or document visits."
          />
        ) : (
          <div className="space-y-3">
            {upcoming.map((rem) => (
              <Card
                key={rem.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-brand-turmeric-soft text-ink">
                      {rem.type}
                    </span>
                    <span className="text-xs font-semibold text-brand-teal">
                      {rem.channel}
                    </span>
                  </div>
                  <p className="font-bold text-ink">{rem.title}</p>
                  <p className="text-xs text-ink-muted">
                    Due: {formatDateShort(rem.dueDate, locale)}
                    {rem.schemeName ? ` · ${rem.schemeName}` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => toggleReminderCompleted(rem.id)}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Mark Done</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label="Delete reminder"
                    onClick={() => deleteReminder(rem.id)}
                  >
                    <Trash2 className="w-4 h-4 text-brand-terracotta" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Completed List */}
      {completed.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-ink-muted">
            Completed ({completed.length})
          </h2>
          <div className="space-y-2">
            {completed.map((rem) => (
              <Card
                key={rem.id}
                className="p-3.5 bg-surface-sand/60 flex items-center justify-between gap-3 opacity-80"
              >
                <div>
                  <p className="font-semibold text-sm line-through text-ink-muted">
                    {rem.title}
                  </p>
                  <p className="text-xs text-ink-subtle">
                    Was due {formatDateShort(rem.dueDate, locale)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => toggleReminderCompleted(rem.id)}
                  >
                    Reopen
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteReminder(rem.id)}
                  >
                    <Trash2 className="w-4 h-4 text-brand-terracotta" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
