import { useState, useEffect, useMemo, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  LogOut, Plus, Trash2, Loader2, Upload, Users,
  CreditCard, Check, X, Eye, UserMinus, UserPlus, Search, CalendarIcon,
  DollarSign, TrendingUp, BookOpen, Pencil, Clock, KeyRound,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_STUDENT_PASSWORD,
  ensureStudentLogin,
  resetStudentPassword,
} from "@/lib/studentAuth";
import {
  endOfDay,
  endOfMonth,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import { CourseContentEditor } from "@/components/admin/lms/CourseContentEditor";

type PaymentDatePreset = "all" | "today" | "week" | "month" | "last_month" | "custom";
type PaymentStatusFilter = "all" | "pending" | "approved" | "rejected";

function paymentPresetRange(preset: PaymentDatePreset): { from?: Date; to?: Date } {
  const now = new Date();
  switch (preset) {
    case "today":
      return { from: startOfDay(now), to: endOfDay(now) };
    case "week":
      return { from: startOfWeek(now, { weekStartsOn: 6 }), to: endOfDay(now) };
    case "month":
      return { from: startOfMonth(now), to: endOfDay(now) };
    case "last_month": {
      const prev = subMonths(now, 1);
      return { from: startOfMonth(prev), to: endOfMonth(prev) };
    }
    default:
      return {};
  }
}

export { CourseContentEditor };

// ─── Advanced Course Tab ──────────────────────────────────────────
export function AdvancedCourseTab({ userId }: { userId: string }) {
  return (
    <Tabs defaultValue="courses-mgmt">
      <TabsList className="mb-6">
        <TabsTrigger value="courses-mgmt"><BookOpen className="w-4 h-4 mr-1" /> Courses</TabsTrigger>
        <TabsTrigger value="content"><Upload className="w-4 h-4 mr-1" /> Content</TabsTrigger>
        <TabsTrigger value="students"><Users className="w-4 h-4 mr-1" /> Students</TabsTrigger>
        <TabsTrigger value="payments"><CreditCard className="w-4 h-4 mr-1" /> Payments</TabsTrigger>
      </TabsList>
      <TabsContent value="courses-mgmt"><PaidCoursesManager /></TabsContent>
      <TabsContent value="content"><CourseContentEditor /></TabsContent>
      <TabsContent value="students"><CourseStudentsSection /></TabsContent>
      <TabsContent value="payments"><CoursePaymentsSection userId={userId} /></TabsContent>
    </Tabs>
  );
}

// ─── Paid Courses Manager ──────────────────────────────────────────
export function PaidCoursesManager() {
  const queryClient = useQueryClient();
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState("EGP");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const invalidatePublicPricing = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["public-course-curriculum"] }),
      queryClient.invalidateQueries({ queryKey: ["cms", "catalog"] }),
    ]);
  };

  const fetchCourses = async () => {
    setLoading(true);
    const { data } = await supabase.from("paid_courses").select("*").order("created_at", { ascending: false });
    setCourses(data || []);
    setLoading(false);
  };

  useEffect(() => { fetchCourses(); }, []);

  const resetForm = () => {
    setTitle("");
    setPrice("");
    setCurrency("EGP");
    setEditingId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    const payload = { title: title.trim(), price: price ? parseFloat(price) : 0, currency };
    const { error } = editingId
      ? await supabase.from("paid_courses").update(payload).eq("id", editingId)
      : await supabase.from("paid_courses").insert(payload);
    if (error) toast({ title: "Save failed", description: error.message, variant: "destructive" });
    else {
      toast({ title: editingId ? "Course updated" : "Course added" });
      resetForm();
      fetchCourses();
      await invalidatePublicPricing();
    }
    setSaving(false);
  };

  const startEdit = (c: any) => {
    setEditingId(c.id);
    setTitle(c.title || "");
    setPrice(String(c.price ?? ""));
    setCurrency(c.currency || "EGP");
  };

  const toggleActive = async (id: string, current: boolean) => {
    const { error } = await supabase.from("paid_courses").update({ is_active: !current }).eq("id", id);
    if (error) toast({ title: "Update failed", description: error.message, variant: "destructive" });
    fetchCourses();
    await invalidatePublicPricing();
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
        <h3 className="mb-4 flex items-center gap-2 font-semibold">
          {editingId ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {editingId ? "Edit Paid Course" : "Add Paid Course"}
        </h3>
        <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <Label>Course Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} required className="mt-1" placeholder="e.g. Advanced n8n" />
          </div>
          <div className="w-[120px]">
            <Label>Price</Label>
            <Input type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className="mt-1" placeholder="0.00" />
          </div>
          <div className="w-[90px]">
            <Label>Currency</Label>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="EGP">EGP</option><option value="USD">USD</option><option value="EUR">EUR</option><option value="SAR">SAR</option>
            </select>
          </div>
          <Button type="submit" disabled={saving}>
            {saving ? <Loader2 className="me-1 h-4 w-4 animate-spin" /> : editingId ? <Pencil className="me-1 h-4 w-4" /> : <Plus className="me-1 h-4 w-4" />}
            {editingId ? "Update" : "Add"}
          </Button>
          {editingId && (
            <Button type="button" variant="outline" onClick={resetForm}>Cancel</Button>
          )}
        </form>
      </div>

      <div className="space-y-3">
        <h3 className="font-semibold">Paid Courses ({courses.length})</h3>
        {courses.map((c) => (
          <div key={c.id} className="flex items-center justify-between rounded-xl border border-border bg-card p-4 shadow-sm">
            <div>
              <p className="font-semibold">{c.title}</p>
              <p className="text-sm text-muted-foreground">{c.price} {c.currency} · {c.is_active ? "Active" : "Inactive"}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => startEdit(c)}>
                <Pencil className="me-1 h-4 w-4" /> Edit
              </Button>
              <Button variant={c.is_active ? "destructive" : "default"} size="sm" onClick={() => toggleActive(c.id, c.is_active)}>
                {c.is_active ? "Deactivate" : "Activate"}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const PAYMENTS_CHANGED_EVENT = "payment-submissions-changed";

function notifyPaymentsChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(PAYMENTS_CHANGED_EVENT));
}

// ─── Course Students Section ──────────────────────────────────────
type StudentsSectionVariant = "full" | "list" | "add";

export function CourseStudentsSection({
  variant = "full",
  addedBy = "admin",
  userId,
}: {
  variant?: StudentsSectionVariant;
  addedBy?: string;
  userId?: string;
} = {}) {
  const [students, setStudents] = useState<any[]>([]);
  const [accessMap, setAccessMap] = useState<Record<string, any[]>>({});
  const [paidCourses, setPaidCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("EGP");
  const [discountCode, setDiscountCode] = useState("");
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [addLoading, setAddLoading] = useState(false);
  const [addSuccess, setAddSuccess] = useState(false);
  const [lastAddedName, setLastAddedName] = useState("");
  const nameInputRef = useRef<HTMLInputElement>(null);
  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCourse, setFilterCourse] = useState("");
  const [filterStatus, setFilterStatus] = useState<"all" | "active" | "inactive">("all");
  const [resettingPasswordId, setResettingPasswordId] = useState<string | null>(null);

  const showForm = variant === "full" || variant === "add";
  const showList = variant === "full" || variant === "list";

  const fetchAll = async () => {
    setLoading(true);
    const [studentsRes, coursesRes, accessRes] = await Promise.all([
      supabase.from("course_students").select("*").order("created_at", { ascending: false }),
      supabase.from("paid_courses").select("*").order("title"),
      supabase.from("course_student_access").select("*"),
    ]);
    setStudents(studentsRes.data || []);
    setPaidCourses(coursesRes.data || []);
    const map: Record<string, any[]> = {};
    (accessRes.data || []).forEach((a: any) => {
      if (!map[a.student_id]) map[a.student_id] = [];
      map[a.student_id].push(a);
    });
    setAccessMap(map);
    setLoading(false);
  };

  useEffect(() => {
    void fetchAll();
  }, []);

  useEffect(() => {
    if (variant === "add") nameInputRef.current?.focus();
  }, [variant]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const matchesSearch =
        !searchQuery ||
        s.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.email.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = filterStatus === "all" || (filterStatus === "active" ? s.is_active : !s.is_active);
      const matchesCourse = !filterCourse || (accessMap[s.id] || []).some((a: any) => a.course_id === filterCourse);
      return matchesSearch && matchesStatus && matchesCourse;
    });
  }, [students, searchQuery, filterStatus, filterCourse, accessMap]);

  const toggleActive = async (id: string, current: boolean) => {
    await supabase.from("course_students").update({ is_active: !current }).eq("id", id);
    void fetchAll();
  };

  const handleResetPassword = async (studentId: string, studentEmail: string) => {
    if (
      !window.confirm(
        `Reset password for ${studentEmail} to ${DEFAULT_STUDENT_PASSWORD}?`,
      )
    ) {
      return;
    }
    setResettingPasswordId(studentId);
    try {
      const result = await resetStudentPassword(studentId);
      if (result.error) {
        toast({ title: "Password reset failed", description: result.error, variant: "destructive" });
      } else {
        toast({
          title: "Password reset",
          description: `New password: ${result.password || DEFAULT_STUDENT_PASSWORD}`,
        });
      }
    } catch (error) {
      toast({
        title: "Password reset failed",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setResettingPasswordId(null);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) {
      toast({ title: "Select a course", variant: "destructive" });
      return;
    }
    setAddLoading(true);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    const { data: studentData, error: studentError } = await supabase
      .from("course_students")
      .upsert({ email: trimmedEmail, full_name: trimmedName, is_active: true, added_by: addedBy }, { onConflict: "email" })
      .select("id")
      .single();

    if (studentError) {
      toast({ title: "Could not add student", description: studentError.message, variant: "destructive" });
      setAddLoading(false);
      return;
    }

    let loginReady = false;
    let loginError: string | undefined;
    if (studentData) {
      const { error: accessError } = await supabase
        .from("course_student_access")
        .upsert({ student_id: studentData.id, course_id: selectedCourseId }, { onConflict: "student_id,course_id" });
      if (accessError) {
        toast({ title: "Student saved but access failed", description: accessError.message, variant: "destructive" });
        setAddLoading(false);
        return;
      }

      const login = await ensureStudentLogin(trimmedEmail, studentData.id);
      loginReady = login.ok;
      loginError = login.error;
      if (!login.ok) {
        toast({
          title: "Student saved — login setup failed",
          description: `${login.error || "Unknown error"}. Use Reset password so they can sign in with ${DEFAULT_STUDENT_PASSWORD}.`,
          variant: "destructive",
        });
      }
    }

    const trimmedDiscount = discountCode.trim() || null;
    const parsedAmount = amount.trim() ? Number.parseFloat(amount) : null;

    const paymentPayload: Record<string, unknown> = {
      email: trimmedEmail,
      full_name: trimmedName,
      phone: "-",
      payment_method: "instapay",
      screenshot_url: "-",
      status: "approved",
      amount: Number.isFinite(parsedAmount) ? parsedAmount : null,
      currency,
      course_id: selectedCourseId,
      reviewed_at: new Date().toISOString(),
      reviewed_by: userId || null,
    };
    if (trimmedDiscount) paymentPayload.discount_code = trimmedDiscount;

    let { error: paymentError } = await supabase.from("payment_submissions").insert(paymentPayload as any);
    let discountSkipped = false;

    // Remote DB may not have discount_code yet (migration not applied).
    if (paymentError && /discount_code/i.test(paymentError.message)) {
      delete paymentPayload.discount_code;
      ({ error: paymentError } = await supabase.from("payment_submissions").insert(paymentPayload as any));
      discountSkipped = Boolean(trimmedDiscount) && !paymentError;
    }

    if (paymentError) {
      toast({
        title: "Student added, payment record failed",
        description: paymentError.message,
        variant: "destructive",
      });
      setAddLoading(false);
      if (showList) void fetchAll();
      return;
    }

    notifyPaymentsChanged();
    setAddLoading(false);
    setAddSuccess(true);
    setLastAddedName(trimmedName);
    setName("");
    setEmail("");
    setAmount("");
    setDiscountCode("");
    // Keep course selected for rapid consecutive adds
    setTimeout(() => setAddSuccess(false), 2500);
    nameInputRef.current?.focus();
    if (showList) void fetchAll();

    const loginHint = loginReady
      ? ` Default password: ${DEFAULT_STUDENT_PASSWORD}.`
      : loginError
        ? ` Login setup failed — use Reset password (${DEFAULT_STUDENT_PASSWORD}).`
        : "";
    toast({
      title: "Student added",
      description: discountSkipped
        ? `${trimmedName} can access the course. Discount code was not saved — add payment_submissions.discount_code in Supabase.${loginHint}`
        : `${trimmedName} can access the course now.${loginHint}`,
    });
  };

  const getCourseNames = (studentId: string) => {
    const accesses = accessMap[studentId] || [];
    return accesses.map((a: any) => paidCourses.find((c) => c.id === a.course_id)?.title).filter(Boolean);
  };

  const activeCourses = paidCourses.filter((c) => c.is_active);

  if (loading && variant !== "add") {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (variant === "add") {
    return (
      <div className="mx-auto w-full max-w-lg space-y-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6">
          <div className="mb-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-navy">
              <UserPlus className="h-5 w-5 text-primary" />
              Add student
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Fill the form and hit Add — keeps the course selected for the next person.</p>
          </div>

          <form onSubmit={(e) => void handleAdd(e)} className="space-y-4">
            <div>
              <Label htmlFor="team-add-name">Full name</Label>
              <Input
                id="team-add-name"
                ref={nameInputRef}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoComplete="name"
                className="mt-1.5 h-11"
                placeholder="Student name"
              />
            </div>
            <div>
              <Label htmlFor="team-add-email">Email</Label>
              <Input
                id="team-add-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                className="mt-1.5 h-11"
                placeholder="student@email.com"
              />
            </div>
            <div>
              <Label htmlFor="team-add-course">Course</Label>
              <select
                id="team-add-course"
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                required
                className="mt-1.5 flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">Select course</option>
                {activeCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-[1fr_110px] gap-3">
              <div>
                <Label htmlFor="team-add-amount">Amount (optional)</Label>
                <Input
                  id="team-add-amount"
                  type="number"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="mt-1.5 h-11"
                  placeholder="0.00"
                />
              </div>
              <div>
                <Label htmlFor="team-add-currency">Currency</Label>
                <select
                  id="team-add-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="mt-1.5 flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="EGP">EGP</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="SAR">SAR</option>
                </select>
              </div>
            </div>

            <div>
              <Label htmlFor="team-add-discount">
                Discount code <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="team-add-discount"
                value={discountCode}
                onChange={(e) => setDiscountCode(e.target.value)}
                className="mt-1.5 h-11"
                placeholder="Enter code if they have one"
                autoComplete="off"
              />
            </div>

            <Button type="submit" size="lg" className="h-12 w-full" disabled={addLoading || loading}>
              {addLoading ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Plus className="me-2 h-4 w-4" />}
              Add student
            </Button>
          </form>

          {addSuccess && (
            <p className="mt-4 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm font-medium text-emerald-700">
              Added {lastAddedName}. Ready for the next one.
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {showList && (
        <div className="flex gap-4">
          <div className="flex-1 rounded-xl border border-border bg-card p-4 text-center">
            <p className="text-3xl font-bold text-primary">{students.length}</p>
            <p className="text-sm text-muted-foreground">Total Students</p>
          </div>
          <div className="flex-1 rounded-xl border border-border bg-card p-4 text-center">
            <p className="text-3xl font-bold text-green-500">{students.filter((s) => s.is_active).length}</p>
            <p className="text-sm text-muted-foreground">Active</p>
          </div>
          <div className="flex-1 rounded-xl border border-border bg-card p-4 text-center">
            <p className="text-3xl font-bold text-destructive">{students.filter((s) => !s.is_active).length}</p>
            <p className="text-sm text-muted-foreground">Inactive</p>
          </div>
        </div>
      )}

      {showForm && variant === "full" && (
        <div className="rounded-xl border border-border bg-card p-6">
          <h3 className="mb-4 flex items-center gap-2 font-semibold">
            <UserPlus className="h-4 w-4" /> Add Student
          </h3>
          <form onSubmit={(e) => void handleAdd(e)} className="flex flex-wrap items-end gap-3">
            <div className="min-w-[140px] flex-1">
              <Label>Full Name</Label>
              <Input
                ref={nameInputRef}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="mt-1"
                placeholder="Student name"
              />
            </div>
            <div className="min-w-[140px] flex-1">
              <Label>Email</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="mt-1" placeholder="student@email.com" />
            </div>
            <div className="w-[180px]">
              <Label>Course *</Label>
              <select
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                required
                className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">Select course</option>
                {activeCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-[100px]">
              <Label>Amount</Label>
              <Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1" placeholder="0.00" />
            </div>
            <div className="w-[80px]">
              <Label>Currency</Label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="EGP">EGP</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="SAR">SAR</option>
              </select>
            </div>
            <div className="min-w-[140px] flex-1">
              <Label>Discount code</Label>
              <Input
                value={discountCode}
                onChange={(e) => setDiscountCode(e.target.value)}
                className="mt-1"
                placeholder="Optional"
                autoComplete="off"
              />
            </div>
            <Button type="submit" disabled={addLoading}>
              {addLoading ? <Loader2 className="me-1 h-4 w-4 animate-spin" /> : <Plus className="me-1 h-4 w-4" />} Add
            </Button>
          </form>
          {addSuccess && <p className="mt-2 text-sm text-green-500">Student added successfully!</p>}
        </div>
      )}

      {showList && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search by name or email..." className="pl-9" />
            </div>
            <select
              value={filterCourse}
              onChange={(e) => setFilterCourse(e.target.value)}
              className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">All Courses</option>
              {paidCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{filteredStudents.length} students shown</p>
            {filteredStudents.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-xl border border-border bg-card p-4">
                <div>
                  <p className="font-semibold">{s.full_name}</p>
                  <p className="text-sm text-muted-foreground">
                    {s.email} · Added via {s.added_by}
                  </p>
                  {getCourseNames(s.id).length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {getCourseNames(s.id).map((courseName, i) => (
                        <span key={i} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                          {courseName}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={resettingPasswordId === s.id}
                    onClick={() => void handleResetPassword(s.id, s.email)}
                  >
                    {resettingPasswordId === s.id ? (
                      <Loader2 className="me-1 h-4 w-4 animate-spin" />
                    ) : (
                      <KeyRound className="me-1 h-4 w-4" />
                    )}
                    Reset password
                  </Button>
                  <Button variant={s.is_active ? "destructive" : "default"} size="sm" onClick={() => void toggleActive(s.id, s.is_active)}>
                    {s.is_active ? (
                      <>
                        <UserMinus className="me-1 h-4 w-4" /> Deactivate
                      </>
                    ) : (
                      "Activate"
                    )}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Course Payments Section ──────────────────────────────────────
export function CoursePaymentsSection({ userId }: { userId: string }) {
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const [payments, setPayments] = useState<any[]>([]);
  const [paidCourses, setPaidCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  // Filters — default to this month so the dashboard is actionable
  const initialMonth = paymentPresetRange("month");
  const [filterCourse, setFilterCourse] = useState("");
  const [filterStatus, setFilterStatus] = useState<PaymentStatusFilter>("all");
  const [datePreset, setDatePreset] = useState<PaymentDatePreset>("month");
  const [dateFrom, setDateFrom] = useState<Date | undefined>(initialMonth.from);
  const [dateTo, setDateTo] = useState<Date | undefined>(initialMonth.to);
  // Course assignment for approval
  const [approvalCourseMap, setApprovalCourseMap] = useState<Record<string, string>>({});

  const applyDatePreset = (preset: PaymentDatePreset) => {
    setDatePreset(preset);
    if (preset === "custom") return;
    const range = paymentPresetRange(preset);
    setDateFrom(range.from);
    setDateTo(range.to);
  };

  const setCustomFrom = (date: Date | undefined) => {
    setDatePreset("custom");
    setDateFrom(date);
  };

  const setCustomTo = (date: Date | undefined) => {
    setDatePreset("custom");
    setDateTo(date);
  };

  const clearFilters = () => {
    setFilterCourse("");
    setFilterStatus("all");
    applyDatePreset("all");
  };

  const fetchAll = async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    const [paymentsRes, coursesRes] = await Promise.all([
      supabase.from("payment_submissions").select("*").order("created_at", { ascending: false }),
      supabase.from("paid_courses").select("*").order("title"),
    ]);
    setPayments(paymentsRes.data || []);
    setPaidCourses(coursesRes.data || []);
    if (!opts?.silent) setLoading(false);
  };

  useEffect(() => {
    void fetchAll();

    const refresh = () => void fetchAll({ silent: true });
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };

    window.addEventListener("focus", refresh);
    window.addEventListener(PAYMENTS_CHANGED_EVENT, refresh);
    document.addEventListener("visibilitychange", onVisible);
    const intervalId = window.setInterval(refresh, 20_000);

    const channel = supabase
      .channel(`payment_submissions_${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "payment_submissions" }, refresh)
      .subscribe();

    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener(PAYMENTS_CHANGED_EVENT, refresh);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(intervalId);
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      const matchesCourse = !filterCourse || p.course_id === filterCourse;
      const matchesStatus = filterStatus === "all" || p.status === filterStatus;
      const pDate = new Date(p.created_at);
      const matchesFrom = !dateFrom || pDate >= startOfDay(dateFrom);
      const matchesTo = !dateTo || pDate <= endOfDay(dateTo);
      return matchesCourse && matchesStatus && matchesFrom && matchesTo;
    });
  }, [payments, filterCourse, filterStatus, dateFrom, dateTo]);

  const approvedPayments = useMemo(() => filteredPayments.filter(p => p.status === "approved"), [filteredPayments]);
  const revenueByCurrency = useMemo(() => {
    const map: Record<string, number> = {};
    approvedPayments.forEach(p => {
      const cur = p.currency || "EGP";
      map[cur] = (map[cur] || 0) + (p.amount || 0);
    });
    return map;
  }, [approvedPayments]);
  const totalRevenue = useMemo(() => approvedPayments.reduce((sum, p) => sum + (p.amount || 0), 0), [approvedPayments]);
  const avgPayment = approvedPayments.length > 0 ? totalRevenue / approvedPayments.length : 0;

  const handleAction = async (id: string, status: "approved" | "rejected", email: string, fullName: string) => {
    const courseId = approvalCourseMap[id] || null;
    if (status === "approved" && !courseId) {
      toast({ title: "Course required", description: "Select a course before approving.", variant: "destructive" });
      return;
    }

    setActionLoading(id);
    const { error } = await supabase.from("payment_submissions")
      .update({ status, reviewed_by: userId, reviewed_at: new Date().toISOString(), course_id: courseId })
      .eq("id", id);

    if (error) {
      toast({ title: "Update failed", description: error.message, variant: "destructive" });
      setActionLoading(null);
      return;
    }

    if (status === "approved" && courseId) {
      const normalizedEmail = email.trim().toLowerCase();
      const { data: studentData } = await supabase.from("course_students").upsert(
        {
          email: normalizedEmail,
          full_name: fullName.trim() || normalizedEmail,
          is_active: true,
          added_by: "payment",
        },
        { onConflict: "email" }
      ).select("id").single();

      if (studentData) {
        await supabase.from("course_student_access").upsert(
          { student_id: studentData.id, course_id: courseId },
          { onConflict: "student_id,course_id" }
        );

        const login = await ensureStudentLogin(normalizedEmail, studentData.id);
        if (!login.ok) {
          toast({
            title: "Student saved — login setup failed",
            description: `${login.error || "Unknown error"}. Use Reset password so they can sign in with ${DEFAULT_STUDENT_PASSWORD}.`,
            variant: "destructive",
          });
        }
      }
    }
    setActionLoading(null);
    notifyPaymentsChanged();
    void fetchAll();
  };

  const getCourseName = (courseId: string | null) => {
    if (!courseId) return null;
    return paidCourses.find(c => c.id === courseId)?.title || "Unknown";
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-4">
      {/* Insights */}
      <div className="flex gap-4 mb-2">
        <div className="glass rounded-xl p-4 flex-1 text-center">
          <DollarSign className="w-5 h-5 mx-auto mb-1 text-green-500" />
          <div className="space-y-0.5">
            {Object.keys(revenueByCurrency).length > 0 ? Object.entries(revenueByCurrency).map(([cur, amt]) => (
              <p key={cur} className="text-lg font-bold text-green-500">{amt.toFixed(2)} <span className="text-xs font-normal text-muted-foreground">{cur}</span></p>
            )) : <p className="text-2xl font-bold text-green-500">0.00</p>}
          </div>
          <p className="text-xs text-muted-foreground">Total Revenue</p>
        </div>
        <div className="glass rounded-xl p-4 flex-1 text-center">
          <TrendingUp className="w-5 h-5 mx-auto mb-1 text-primary" />
          <p className="text-2xl font-bold text-primary">{approvedPayments.length}</p>
          <p className="text-xs text-muted-foreground">Approved</p>
        </div>
        <div className="glass rounded-xl p-4 flex-1 text-center">
          <CreditCard className="w-5 h-5 mx-auto mb-1 text-muted-foreground" />
          <p className="text-2xl font-bold">{avgPayment.toFixed(2)}</p>
          <p className="text-xs text-muted-foreground">Avg Payment</p>
        </div>
        <div className="glass rounded-xl p-4 flex-1 text-center">
          <Clock className="w-5 h-5 mx-auto mb-1 text-yellow-500" />
          <p className="text-2xl font-bold text-yellow-500">{filteredPayments.filter(p => p.status === "pending").length}</p>
          <p className="text-xs text-muted-foreground">Pending</p>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["all", isAr ? "الكل" : "All time"],
              ["today", isAr ? "اليوم" : "Today"],
              ["week", isAr ? "هذا الأسبوع" : "This week"],
              ["month", isAr ? "هذا الشهر" : "This month"],
              ["last_month", isAr ? "الشهر الماضي" : "Last month"],
              ["custom", isAr ? "تخصيص" : "Custom"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={datePreset === value ? "default" : "outline"}
              className="rounded-full"
              onClick={() => applyDatePreset(value)}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" size="sm" onClick={() => void fetchAll({ silent: true })}>
            Refresh
          </Button>
          <select
            value={filterCourse}
            onChange={(e) => setFilterCourse(e.target.value)}
            className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="">{isAr ? "كل الكورسات" : "All Courses"}</option>
            {paidCourses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as PaymentStatusFilter)}
            className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="all">{isAr ? "كل الحالات" : "All statuses"}</option>
            <option value="pending">{isAr ? "قيد المراجعة" : "Pending"}</option>
            <option value="approved">{isAr ? "مقبول" : "Approved"}</option>
            <option value="rejected">{isAr ? "مرفوض" : "Rejected"}</option>
          </select>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn("w-[150px] justify-start text-left font-normal", !dateFrom && "text-muted-foreground")}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {dateFrom ? format(dateFrom, "PP") : isAr ? "من تاريخ" : "From date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={dateFrom}
                onSelect={setCustomFrom}
                className={cn("p-3 pointer-events-auto")}
              />
            </PopoverContent>
          </Popover>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn("w-[150px] justify-start text-left font-normal", !dateTo && "text-muted-foreground")}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {dateTo ? format(dateTo, "PP") : isAr ? "إلى تاريخ" : "To date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar mode="single" selected={dateTo} onSelect={setCustomTo} className={cn("p-3 pointer-events-auto")} />
            </PopoverContent>
          </Popover>
          {(filterCourse || filterStatus !== "all" || datePreset !== "all") && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              {isAr ? "مسح الفلاتر" : "Clear filters"}
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {isAr
            ? `${filteredPayments.length} نتيجة · الإحصائيات فوق بتعكس الفلتر الحالي`
            : `${filteredPayments.length} results · Stats above follow the current filters`}
        </p>
      </div>

      {filteredPayments.length === 0 ? (
        <p className="text-muted-foreground">No submissions match your filters.</p>
      ) : (
        <div className="space-y-4">
          {filteredPayments.map((p) => (
            <div key={p.id} className="glass rounded-xl p-6 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold">{p.full_name}</p>
                  <p className="text-sm text-muted-foreground">{p.email} · {p.phone}</p>
                </div>
                <span className={`px-3 py-1 text-xs font-semibold rounded-full ${
                  p.status === "approved" ? "bg-green-500/10 text-green-500" :
                  p.status === "rejected" ? "bg-destructive/10 text-destructive" :
                  "bg-yellow-500/10 text-yellow-500"
                }`}>
                  {p.status}
                </span>
              </div>
              <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                <span className="capitalize">{p.payment_method?.replace("_", " ")}</span>
                {p.amount != null && <span className="font-semibold text-foreground">{p.amount} {p.currency || "EGP"}</span>}
                {p.discount_code && (
                  <span className="rounded-full bg-violet-500/10 px-2 py-0.5 text-xs font-semibold text-violet-700">
                    Code: {p.discount_code}
                  </span>
                )}
                {getCourseName(p.course_id) && <span className="px-2 py-0.5 text-xs rounded-full bg-primary/10 text-primary">{getCourseName(p.course_id)}</span>}
                <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {new Date(p.created_at).toLocaleDateString()}</span>
              </div>
              {p.screenshot_url && p.screenshot_url !== "-" && (
                <a href={p.screenshot_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-primary text-sm hover:underline">
                  <Eye className="w-4 h-4" /> View Screenshot
                </a>
              )}
              {p.status === "pending" && (
                <div className="flex gap-2 pt-2 items-center flex-wrap">
                  <select
                    value={approvalCourseMap[p.id] || ""}
                    onChange={(e) => setApprovalCourseMap(prev => ({ ...prev, [p.id]: e.target.value }))}
                    className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="">Assign course...</option>
                    {paidCourses.filter(c => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                  <Button size="sm" onClick={() => handleAction(p.id, "approved", p.email, p.full_name)} disabled={actionLoading === p.id}>
                    <Check className="w-4 h-4 mr-1" /> Approve
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => handleAction(p.id, "rejected", p.email, p.full_name)} disabled={actionLoading === p.id}>
                    <X className="w-4 h-4 mr-1" /> Reject
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Employees Tab ──────────────────────────────────────────────
export function EmployeesTab({ session }: { session: any }) {
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState("");
  const [addSuccess, setAddSuccess] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState<string | null>(null);

  const fetchEmployees = async () => {
    setLoading(true);
    const { data } = await supabase.from("user_roles").select("*").eq("role", "team");
    setEmployees(data || []);
    setLoading(false);
  };

  useEffect(() => { fetchEmployees(); }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddLoading(true);
    setAddError("");
    setAddSuccess(false);
    const { data, error } = await supabase.functions.invoke("invite-employee", { body: { name, email, password } });
    if (error || data?.error) {
      setAddError(data?.error || error?.message || "Failed to add employee");
    } else {
      setAddSuccess(true);
      setName(""); setEmail(""); setPassword("");
      fetchEmployees();
      setTimeout(() => setAddSuccess(false), 3000);
    }
    setAddLoading(false);
  };

  const handleDelete = async (userId: string) => {
    if (!window.confirm("Delete this employee account?")) return;
    setDeleteLoading(userId);
    const { error, data } = await supabase.functions.invoke("invite-employee", { body: { action: "delete", userId } });
    if (error || data?.error) {
      toast({ title: "Delete failed", description: data?.error || error?.message, variant: "destructive" });
    }
    setDeleteLoading(null);
    fetchEmployees();
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-8">
      <div className="max-w-md">
        <h2 className="text-lg font-bold mb-4">Add Employee</h2>
        <form onSubmit={handleAdd} className="space-y-4">
          <div><Label>Full Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} required className="mt-1" placeholder="Employee name" /></div>
          <div><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="mt-1" placeholder="employee@example.com" /></div>
          <div><Label>Password</Label><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="mt-1" placeholder="Min 6 characters" minLength={6} /></div>
          {addError && <p className="text-destructive text-sm">{addError}</p>}
          {addSuccess && <p className="text-green-500 text-sm">Employee added successfully!</p>}
          <Button type="submit" disabled={addLoading}>{addLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}<Plus className="w-4 h-4 mr-1" /> Add Employee</Button>
        </form>
      </div>
      <div>
        <h2 className="text-lg font-bold mb-4">Team Members ({employees.length})</h2>
        {employees.length === 0 ? <p className="text-muted-foreground">No employees added yet.</p> : (
          <div className="space-y-3">
            {employees.map((emp) => (
              <div key={emp.id} className="glass rounded-xl p-4 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-sm">{emp.user_id}</p>
                  <p className="text-xs text-muted-foreground">Role: {emp.role}</p>
                </div>
                <Button variant="destructive" size="sm" onClick={() => handleDelete(emp.user_id)} disabled={deleteLoading === emp.user_id}>
                  {deleteLoading === emp.user_id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4 mr-1" />} Remove
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

