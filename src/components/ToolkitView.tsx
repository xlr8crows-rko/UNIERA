import React, { useMemo, useState } from 'react';
import {
  Check,
  Mail,
  MapPin,
  Phone,
  Plus,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import {
  CampusContact,
  QuickTask,
  SemesterExpense,
} from '../types/academic';
import { formatShortDate, getTodayISO } from '../utils/formatting';

interface ToolkitViewProps {
  semesterName: string;
  currencySymbol: string;
  tasks: QuickTask[];
  contacts: CampusContact[];
  expenses: SemesterExpense[];
  onAddTask: (task: Omit<QuickTask, 'id' | 'semesterId'>) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onAddContact: (contact: Omit<CampusContact, 'id'>) => void;
  onDeleteContact: (id: string) => void;
  onAddExpense: (expense: Omit<SemesterExpense, 'id' | 'semesterId'>) => void;
  onDeleteExpense: (id: string) => void;
  onChangeCurrency: (symbol: string) => void;
}

export const ToolkitView: React.FC<ToolkitViewProps> = ({
  semesterName,
  currencySymbol,
  tasks,
  contacts,
  expenses,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAddContact,
  onDeleteContact,
  onAddExpense,
  onDeleteExpense,
  onChangeCurrency,
}) => {
  // Tasks form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCat, setTaskCat] = useState<QuickTask['category']>('Academic');
  const [taskDue, setTaskDue] = useState('');

  // Contact form
  const [showContactForm, setShowContactForm] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactRole, setContactRole] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactOffice, setContactOffice] = useState('');
  const [contactHours, setContactHours] = useState('');

  // Expense form
  const [expTitle, setExpTitle] = useState('');
  const [expCat, setExpCat] = useState<SemesterExpense['category']>('Books');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(getTodayISO());

  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    onAddTask({
      title: taskTitle.trim(),
      completed: false,
      category: taskCat,
      dueDate: taskDue || undefined,
    });
    setTaskTitle('');
    setTaskDue('');
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactRole.trim()) return;
    onAddContact({
      name: contactName.trim(),
      role: contactRole.trim(),
      email: contactEmail.trim() || undefined,
      phone: contactPhone.trim() || undefined,
      office: contactOffice.trim() || undefined,
      hours: contactHours.trim() || undefined,
    });
    setContactName('');
    setContactRole('');
    setContactEmail('');
    setContactPhone('');
    setContactOffice('');
    setContactHours('');
    setShowContactForm(false);
  };

  const handleExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(expAmount);
    if (!expTitle.trim() || !num || num <= 0) return;
    onAddExpense({
      title: expTitle.trim(),
      category: expCat,
      amount: num,
      date: expDate,
    });
    setExpTitle('');
    setExpAmount('');
  };

  const totalSpent = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amount, 0),
    [expenses]
  );

  const categoryTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of expenses) {
      map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
    }
    return Array.from(map.entries());
  }, [expenses]);

  const sortedExpenses = [...expenses].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Campus Errands & Admin Checklist (6 cols) */}
        <section className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              University Checklist &amp; Errands
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Admit cards, library returns, fee receipts, internship forms, and hostel admin
            </p>
          </div>

          <form
            onSubmit={handleTaskSubmit}
            className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Add campus task (e.g., Renew library books)..."
              className="flex-1 min-w-[180px] text-xs px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <select
              value={taskCat}
              onChange={(e) => setTaskCat(e.target.value as QuickTask['category'])}
              className="text-xs px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
            >
              <option value="Academic">Academic</option>
              <option value="Admin">Admin</option>
              <option value="Personal">Personal</option>
            </select>
            <input
              type="date"
              value={taskDue}
              onChange={(e) => setTaskDue(e.target.value)}
              className="text-xs font-mono px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
            />
            <button
              type="submit"
              className="px-3.5 py-2 text-xs font-medium bg-accent text-white rounded inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 max-h-[380px] overflow-y-auto">
            {tasks.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No campus tasks yet.
              </div>
            ) : (
              tasks.map((task) => (
                <div
                  key={task.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        task.completed
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                      aria-label={`Toggle ${task.title}`}
                    >
                      {task.completed ? <Check className="w-3 h-3" /> : null}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`text-sm ${
                          task.completed
                            ? 'line-through text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {task.title}
                      </p>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {task.category}
                        {task.dueDate ? ` · Due ${formatShortDate(task.dueDate)}` : ''}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 shrink-0"
                    aria-label="Delete task"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Semester Expenses & Textbook Budget (6 cols) */}
        <section className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Semester Expenses · {semesterName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Track exam fees, textbooks, printing, lab kits, and campus spending
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <select
                value={currencySymbol}
                onChange={(e) => onChangeCurrency(e.target.value)}
                aria-label="Currency symbol"
                className="text-xs font-mono px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                <option value="₹">₹ INR</option>
                <option value="$">$ USD</option>
                <option value="€">€ EUR</option>
                <option value="£">£ GBP</option>
              </select>
              <div className="text-right">
                <span className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {currencySymbol}
                  {totalSpent.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {categoryTotals.length > 0 ? (
            <div className="px-5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
              {categoryTotals.map(([cat, amt]) => (
                <span key={cat}>
                  {cat}: {currencySymbol}
                  {amt.toLocaleString()}
                </span>
              ))}
            </div>
          ) : null}

          <form
            onSubmit={handleExpenseSubmit}
            className="p-4 border-b border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2"
          >
            <input
              type="text"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Expense item (e.g., Lab coat)"
              className="sm:col-span-4 text-xs px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              required
            />
            <select
              value={expCat}
              onChange={(e) => setExpCat(e.target.value as SemesterExpense['category'])}
              className="sm:col-span-3 text-xs px-2 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
            >
              <option value="Books">Books</option>
              <option value="Lab & Fees">Lab &amp; Fees</option>
              <option value="Supplies">Supplies</option>
              <option value="Housing & Mess">Housing &amp; Mess</option>
              <option value="Other">Other</option>
            </select>
            <input
              type="number"
              min={1}
              step="any"
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder="Amount"
              className="sm:col-span-2 text-xs font-mono px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              required
            />
            <input
              type="date"
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="sm:col-span-2 text-xs font-mono px-2 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
            />
            <button
              type="submit"
              className="sm:col-span-1 py-2 text-xs font-medium bg-accent text-white rounded inline-flex items-center justify-center"
              aria-label="Add expense"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 max-h-[340px] overflow-y-auto">
            {sortedExpenses.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                <Wallet className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                No expenses recorded for this semester.
              </div>
            ) : (
              sortedExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {exp.title}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                      {exp.category} · {formatShortDate(exp.date)}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {currencySymbol}
                      {exp.amount.toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(exp.id)}
                      className="p-1 text-slate-400 hover:text-rose-600"
                      aria-label="Delete expense"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Campus & Faculty Contacts Directory */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-400" />
              Campus Offices, TAs &amp; Faculty Directory
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Keep faculty office hours, TA emails, exam cell, and library desk details handy
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowContactForm((v) => !v)}
            className="px-3.5 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Add Contact
          </button>
        </div>

        {showContactForm ? (
          <form
            onSubmit={handleContactSubmit}
            className="my-4 p-4 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 grid grid-cols-1 sm:grid-cols-3 gap-3"
          >
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Name (e.g., Dr. Kavita Rao)"
              className="text-xs px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              required
            />
            <input
              type="text"
              value={contactRole}
              onChange={(e) => setContactRole(e.target.value)}
              placeholder="Role (e.g., CS301 Teaching Assistant)"
              className="text-xs px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              required
            />
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="Email (optional)"
              className="text-xs px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="Phone / Ext (optional)"
              className="text-xs px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={contactOffice}
              onChange={(e) => setContactOffice(e.target.value)}
              placeholder="Office / Room (optional)"
              className="text-xs px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={contactHours}
                onChange={(e) => setContactHours(e.target.value)}
                placeholder="Office hours"
                className="flex-1 text-xs px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-accent text-white rounded"
              >
                Save
              </button>
            </div>
          </form>
        ) : null}

        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          {contacts.map((c) => (
            <div
              key={c.id}
              className="border border-slate-200 dark:border-slate-800 rounded-md p-4 flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {c.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{c.role}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteContact(c.id)}
                    className="text-slate-400 hover:text-rose-600 p-1"
                    aria-label={`Delete ${c.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {c.email ? (
                    <div className="flex items-center gap-1.5 font-mono truncate">
                      <Mail className="w-3 h-3 text-slate-400 shrink-0" /> {c.email}
                    </div>
                  ) : null}
                  {c.phone ? (
                    <div className="flex items-center gap-1.5 font-mono">
                      <Phone className="w-3 h-3 text-slate-400 shrink-0" /> {c.phone}
                    </div>
                  ) : null}
                  {c.office ? (
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" /> {c.office}
                    </div>
                  ) : null}
                </div>
              </div>
              {c.hours ? (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Hours: {c.hours}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
