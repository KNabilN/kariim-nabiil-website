import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { getDeviceFingerprint, getDeviceName, MAX_STUDENT_DEVICES } from "@/lib/deviceFingerprint";
import { provisionStudentAuth } from "@/lib/studentAuth";
import {
  readStudentSession,
  writeStudentSession,
  type StudentSession,
} from "@/lib/studentSession";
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
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [error, setError] = useState("");
  const [blockedStudentId, setBlockedStudentId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const restore = async () => {
      const {
        data: { session: authSession },
      } = await supabase.auth.getSession();

      if (!authSession?.user) {
        if (mounted) setRestoring(false);
        return;
      }

      const { data: student } = await supabase
        .from("course_students")
        .select("id, email, full_name, is_active")
        .eq("auth_user_id", authSession.user.id)
        .maybeSingle();

      if (!mounted) return;

      if (student?.is_active) {
        const session: StudentSession = {
          id: student.id,
          email: student.email,
          fullName: student.full_name || readStudentSession()?.fullName || "",
        };
        writeStudentSession(session);
        onAccess(session);
        return;
      }

      await supabase.auth.signOut();
      setRestoring(false);
    };
    void restore();
    return () => {
      mounted = false;
    };
  }, [onAccess]);

  const registerDevice = async (studentId: string) => {
    const fingerprint = getDeviceFingerprint();
    const deviceName = getDeviceName();

    const { data: devices, error: devicesError } = await supabase
      .from("student_devices")
      .select("id, device_fingerprint")
      .eq("student_id", studentId);

    if (devicesError) throw devicesError;

    const existingDevice = devices?.find((d) => d.device_fingerprint === fingerprint);

    if (!existingDevice) {
      if (devices && devices.length >= MAX_STUDENT_DEVICES) {
        setBlockedStudentId(studentId);
        setError(copy.deviceLimit.replace("{count}", String(MAX_STUDENT_DEVICES)));
        return false;
      }
      const { error: insertError } = await supabase.from("student_devices").insert({
        student_id: studentId,
        device_fingerprint: fingerprint,
        device_name: deviceName,
      });
      if (insertError) throw insertError;
    } else {
      const { error: updateError } = await supabase
        .from("student_devices")
        .update({ last_seen_at: new Date().toISOString() })
        .eq("id", existingDevice.id);
      if (updateError) throw updateError;
    }
    return true;
  };

  const loadStudentAfterAuth = async (authUserId: string) => {
    const { data: student, error: fetchErr } = await supabase
      .from("course_students")
      .select("id, email, full_name, is_active")
      .eq("auth_user_id", authUserId)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (!student) {
      setError(copy.emailNotRegistered);
      await supabase.auth.signOut();
      return null;
    }
    if (!student.is_active) {
      setError(copy.accessDeactivated);
      await supabase.auth.signOut();
      return null;
    }
    return student;
  };

  const signInWithPassword = async (emailValue: string, passwordValue: string) => {
    return supabase.auth.signInWithPassword({
      email: emailValue,
      password: passwordValue,
    });
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setBlockedStudentId(null);

    const emailValue = email.trim().toLowerCase();
    const passwordValue = password;

    try {
      let { data: authData, error: authError } = await signInWithPassword(emailValue, passwordValue);

      // First-time students: provision auth user (default password 123456) then retry once.
      if (authError) {
        const provision = await provisionStudentAuth(emailValue);
        if (provision.error) {
          if (provision.code === "not_registered") {
            setError(copy.emailNotRegistered);
          } else if (provision.code === "deactivated") {
            setError(copy.accessDeactivated);
          } else {
            setError(provision.error);
          }
          return;
        }
        const retry = await signInWithPassword(emailValue, passwordValue);
        authData = retry.data;
        authError = retry.error;
        if (authError && !provision.created) {
          setError(copy.existingAccountWrongPassword);
          return;
        }
      }

      if (authError || !authData.user) {
        setError(authError?.message || copy.wrongPassword);
        return;
      }

      const student = await loadStudentAfterAuth(authData.user.id);
      if (!student) return;

      const ok = await registerDevice(student.id);
      if (!ok) {
        await supabase.auth.signOut();
        return;
      }

      const session: StudentSession = {
        id: student.id,
        email: student.email,
        fullName: student.full_name || "",
      };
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
              autoComplete="email"
            />
          </div>

          <div>
            <Label htmlFor="student-password">{copy.password}</Label>
            <Input
              id="student-password"
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setBlockedStudentId(null);
                setError("");
              }}
              required
              placeholder={copy.passwordPlaceholder}
              className="mt-1"
              autoComplete="current-password"
              minLength={6}
            />
            <p className="mt-1.5 text-xs text-muted-foreground">{copy.defaultPasswordHint}</p>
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
