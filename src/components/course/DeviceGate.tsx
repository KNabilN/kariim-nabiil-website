import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { getDeviceFingerprint, getDeviceName, MAX_STUDENT_DEVICES } from "@/lib/deviceFingerprint";
import {
  hasUsableAccessToken,
  readStudentSession,
  writeStudentSession,
  type StudentSession,
} from "@/lib/studentSession";
import { withAccessToken } from "@/lib/studentAccessToken";
import StudentDevicesPanel from "@/components/course/StudentDevicesPanel";
import { toast } from "@/hooks/use-toast";
import { Loader2, ShieldAlert, Mail, ArrowLeft, ArrowRight } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageProvider";

interface DeviceGateProps {
  onAccess: (student: StudentSession) => void;
}

const DeviceGate = ({ onAccess }: DeviceGateProps) => {
  const { t, dir, locale } = useLanguage();
  const copy = t.course.learn.device;
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [error, setError] = useState("");
  const [blockedStudentId, setBlockedStudentId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const restore = async () => {
      const saved = readStudentSession();
      if (!saved) {
        if (mounted) setRestoring(false);
        return;
      }

      const { data: student } = await supabase
        .from("course_students")
        .select("id, email, full_name, is_active")
        .eq("id", saved.id)
        .maybeSingle();

      if (!mounted) return;

      if (student?.is_active) {
        let session: StudentSession = {
          id: student.id,
          email: student.email,
          fullName: student.full_name || saved.fullName || "",
          accessToken: saved.accessToken,
          accessTokenExpiresAt: saved.accessTokenExpiresAt,
        };
        try {
          if (!hasUsableAccessToken(session)) {
            session = await withAccessToken(session);
          }
        } catch {
          // Fall through without quiz token; learn page still works for video/progress.
        }
        writeStudentSession(session);
        onAccess(session);
        return;
      }

      setRestoring(false);
    };
    void restore();
    return () => {
      mounted = false;
    };
  }, [onAccess]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setBlockedStudentId(null);

    try {
      const { data: student, error: fetchErr } = await supabase
        .from("course_students")
        .select("id, email, full_name, is_active")
        .eq("email", email.trim().toLowerCase())
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!student) {
        setError(copy.emailNotRegistered);
        return;
      }
      if (!student.is_active) {
        setError(copy.accessDeactivated);
        return;
      }

      const fingerprint = getDeviceFingerprint();
      const deviceName = getDeviceName();

      const { data: devices } = await supabase
        .from("student_devices")
        .select("id, device_fingerprint")
        .eq("student_id", student.id);

      const existingDevice = devices?.find((d) => d.device_fingerprint === fingerprint);

      if (!existingDevice) {
        if (devices && devices.length >= MAX_STUDENT_DEVICES) {
          setBlockedStudentId(student.id);
          setError(
            copy.deviceLimit.replace("{count}", String(MAX_STUDENT_DEVICES)),
          );
          return;
        }
        await supabase.from("student_devices").insert({
          student_id: student.id,
          device_fingerprint: fingerprint,
          device_name: deviceName,
        });
      } else {
        await supabase
          .from("student_devices")
          .update({ last_seen_at: new Date().toISOString() })
          .eq("id", existingDevice.id);
      }

      let session: StudentSession = {
        id: student.id,
        email: student.email,
        fullName: student.full_name || "",
      };
      try {
        session = await withAccessToken(session);
      } catch (tokenErr) {
        toast({
          title: copy.limitedQuizAccess,
          description: tokenErr instanceof Error ? tokenErr.message : copy.tokenFailed,
          variant: "destructive",
        });
      }
      writeStudentSession(session);
      onAccess(session);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : copy.genericError);
    } finally {
      setLoading(false);
    }
  };

  if (restoring) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }
  const BackIcon = dir === "rtl" ? ArrowRight : ArrowLeft;

  return (
    <div
      className={`relative flex min-h-screen items-center justify-center bg-background px-6 py-16${locale === "ar" ? " font-arabic" : ""}`}
      dir={dir}
      lang={locale}
    >
      <Link
        to="/"
        className="absolute start-6 top-6 flex min-h-10 items-center gap-2 px-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <BackIcon className="h-4 w-4" />
        {copy.homepage}
      </Link>
      <div className="glass w-full max-w-md space-y-6 rounded-2xl p-8">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
            <Mail className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-2xl font-bold">{copy.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{copy.subtitle}</p>
        </div>

        <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
          <div>
            <Label htmlFor="student-email">{copy.email}</Label>
            <Input
              id="student-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setBlockedStudentId(null);
                setError("");
              }}
              required
              placeholder={copy.emailPlaceholder}
              className="mt-1"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <Button type="submit" className="w-full" disabled={loading}>
            {loading && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {copy.accessCourse}
          </Button>
        </form>

        {blockedStudentId && (
          <div className="space-y-2 border-t border-border pt-4">
            <p className="text-sm font-semibold">{copy.yourDevices}</p>
            <StudentDevicesPanel
              studentId={blockedStudentId}
              compact
              onChanged={({ remaining }) => {
                if (remaining < MAX_STUDENT_DEVICES) {
                  setError("");
                  setBlockedStudentId(null);
                  toast({
                    title: copy.deviceSlotFreed,
                    description: copy.continueOnDevice,
                  });
                }
              }}
            />
            <p className="text-xs text-muted-foreground">
              {copy.removeDeviceHint}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default DeviceGate;
