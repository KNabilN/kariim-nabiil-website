import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, Upload } from "lucide-react";
import CmsEditorChrome from "@/components/admin/cms/CmsEditorChrome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CourseGuestCompany } from "@/data/courseGuests";
import { useCmsDraft } from "@/hooks/useCmsDraft";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import { uploadSiteMedia } from "@/lib/siteCms";
import { defaultCourseGuestsCms } from "@/lib/siteCmsDefaults";
import { cn } from "@/lib/utils";

type GuestDraft = ReturnType<typeof defaultCourseGuestsCms>[number];

function emptyCompany(): CourseGuestCompany {
  return { name: "", logoUrl: "" };
}

function emptyGuest(): GuestDraft {
  return {
    id: `guest-${Date.now()}`,
    name: "",
    role: { en: "", ar: "" },
    linkedinUrl: "",
    photoUrl: "",
    companies: [emptyCompany()],
  };
}

export default function CourseGuestsCmsEditor() {
  const { t, locale } = useLanguage();
  const defaults = useMemo(() => defaultCourseGuestsCms(), []);
  const { draft, setDraft, loading, saving, dirty, save, cancel, resetDefaults } = useCmsDraft(
    "course_guests",
    defaults,
  );
  const [editLocale, setEditLocale] = useState<"en" | "ar">("en");
  const [selectedId, setSelectedId] = useState<string | null>(draft[0]?.id ?? null);
  const [uploading, setUploading] = useState(false);
  const selected = draft.find((item) => item.id === selectedId) || null;

  const updateSelected = (patch: Partial<GuestDraft>) => {
    if (!selected) return;
    setDraft(draft.map((item) => (item.id === selected.id ? { ...item, ...patch } : item)));
  };

  const updateCompany = (index: number, patch: Partial<CourseGuestCompany>) => {
    if (!selected) return;
    const companies = selected.companies.map((company, i) => (i === index ? { ...company, ...patch } : company));
    updateSelected({ companies });
  };

  const moveSelected = (direction: -1 | 1) => {
    if (!selected) return;
    const index = draft.findIndex((item) => item.id === selected.id);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= draft.length) return;
    const next = [...draft];
    const [row] = next.splice(index, 1);
    next.splice(nextIndex, 0, row);
    setDraft(next);
  };

  const addGuest = () => {
    const next = emptyGuest();
    setDraft([...draft, next]);
    setSelectedId(next.id);
  };

  const deleteSelected = () => {
    if (!selected) return;
    if (!window.confirm(t.admin.confirmDelete)) return;
    const next = draft.filter((item) => item.id !== selected.id);
    setDraft(next);
    setSelectedId(next[0]?.id ?? null);
  };

  const upload = async (file: File | undefined, apply: (url: string) => void) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadSiteMedia(file, "course-guests");
      apply(url);
      toast({ title: locale === "ar" ? "تم رفع الصورة" : "Image uploaded" });
    } catch (error) {
      toast({
        title: locale === "ar" ? "فشل الرفع" : "Upload failed",
        description: error instanceof Error ? error.message : String(error),
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    const invalid = draft.find((item) => !item.name.trim());
    if (invalid) {
      setSelectedId(invalid.id);
      toast({
        title: locale === "ar" ? "اسم الضيف مطلوب" : "Guest name is required",
        variant: "destructive",
      });
      return;
    }
    await save();
  };

  return (
    <CmsEditorChrome
      title={t.admin.navCourseGuests}
      description={
        locale === "ar"
          ? "عدّل ضيوف جلسات كورس Agentic AI Engineering. الصورة والاسم يفتحوا لينكدإن."
          : "Edit guests shown on the Agentic AI Engineering course page. The photo and name open LinkedIn."
      }
      loading={loading}
      saving={saving}
      dirty={dirty}
      onSave={() => void handleSave()}
      onCancel={cancel}
      onResetDefaults={resetDefaults}
    >
      <div className="mb-4 flex items-center justify-end">
        <Button type="button" size="sm" onClick={addGuest}>
          <Plus className="me-1 h-4 w-4" />
          {t.admin.add}
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-2">
          {draft.length === 0 ? (
            <p className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
              {t.admin.empty}
            </p>
          ) : (
            draft.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={cn(
                  "flex w-full items-center justify-between rounded-md border px-3 py-3 text-start",
                  item.id === selectedId ? "border-primary bg-primary/5" : "border-border bg-card",
                )}
              >
                <span>
                  <span className="block font-semibold text-navy">{item.name || (locale === "ar" ? "ضيف جديد" : "New guest")}</span>
                  <span className="block text-xs text-muted-foreground">
                    {item.role[editLocale] || item.role.en || item.role.ar}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">{index + 1}</span>
              </button>
            ))
          )}
        </div>

        {selected ? (
          <aside className="space-y-4 rounded-md border border-border bg-card p-4">
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => moveSelected(-1)}>
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => moveSelected(1)}>
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button type="button" variant="destructive" size="sm" className="ms-auto" onClick={deleteSelected}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex gap-2">
              {(["en", "ar"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setEditLocale(code)}
                  className={cn(
                    "rounded-md border px-3 py-1 text-sm",
                    editLocale === code ? "border-primary text-navy" : "border-border text-muted-foreground",
                  )}
                >
                  {code === "en" ? "EN" : "ع"}
                </button>
              ))}
            </div>

            <div>
              <Label>{locale === "ar" ? "الاسم" : "Name"}</Label>
              <Input value={selected.name} onChange={(e) => updateSelected({ name: e.target.value })} className="mt-1" />
            </div>

            <div>
              <Label>{editLocale === "ar" ? "المسمى" : "Role"}</Label>
              <Input
                value={selected.role[editLocale]}
                onChange={(e) => updateSelected({ role: { ...selected.role, [editLocale]: e.target.value } })}
                className="mt-1"
              />
            </div>

            <div>
              <Label>LinkedIn</Label>
              <Input
                value={selected.linkedinUrl}
                onChange={(e) => updateSelected({ linkedinUrl: e.target.value })}
                className="mt-1"
                placeholder="https://www.linkedin.com/in/..."
              />
            </div>

            <div>
              <Label>{locale === "ar" ? "صورة الضيف" : "Portrait"}</Label>
              <div className="mt-1 flex gap-2">
                <Input
                  value={selected.photoUrl}
                  onChange={(e) => updateSelected({ photoUrl: e.target.value })}
                  placeholder="URL or upload"
                />
                <Button type="button" variant="outline" disabled={uploading} asChild>
                  <label className="cursor-pointer">
                    <Upload className="h-4 w-4" />
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => void upload(e.target.files?.[0], (url) => updateSelected({ photoUrl: url }))}
                    />
                  </label>
                </Button>
              </div>
              {selected.photoUrl ? (
                <img src={selected.photoUrl} alt="" className="mt-2 h-24 w-20 rounded-md object-cover" />
              ) : null}
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>{locale === "ar" ? "الشركات (حد أقصى 3)" : "Companies (max 3)"}</Label>
                {selected.companies.length < 3 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => updateSelected({ companies: [...selected.companies, emptyCompany()] })}
                  >
                    <Plus className="me-1 h-4 w-4" />
                    {t.admin.add}
                  </Button>
                ) : null}
              </div>
              {selected.companies.map((company, index) => (
                <div key={index} className="space-y-2 rounded-md border border-border p-3">
                  <div className="flex gap-2">
                    <Input
                      value={company.name}
                      onChange={(e) => updateCompany(index, { name: e.target.value })}
                      placeholder={locale === "ar" ? "اسم الشركة" : "Company name"}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        updateSelected({ companies: selected.companies.filter((_, i) => i !== index) })
                      }
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      value={company.logoUrl}
                      onChange={(e) => updateCompany(index, { logoUrl: e.target.value })}
                      placeholder={locale === "ar" ? "رابط اللوجو" : "Logo URL"}
                    />
                    <Button type="button" variant="outline" disabled={uploading} asChild>
                      <label className="cursor-pointer">
                        <Upload className="h-4 w-4" />
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) =>
                            void upload(e.target.files?.[0], (url) => updateCompany(index, { logoUrl: url }))
                          }
                        />
                      </label>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        ) : null}
      </div>
    </CmsEditorChrome>
  );
}
