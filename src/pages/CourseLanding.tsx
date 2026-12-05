import { Button } from "@/components/ui/button";
import PaymentForm from "@/components/course/PaymentForm";
import { CheckCircle, ArrowLeft, ArrowRight, Youtube, FolderDown, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import { useLanguage } from "@/i18n/LanguageProvider";

const CourseLanding = () => {
  const { t, dir } = useLanguage();
  const learn = t.course.learn;
  const copy = learn.landing;
  const BackIcon = dir === "rtl" ? ArrowRight : ArrowLeft;
  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <nav className="border-b border-border/50 px-6 py-4">
        <div className="container mx-auto flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors">
            <BackIcon className="w-4 h-4" />
            {learn.backToPortfolio}
          </Link>
          <Button asChild variant="outline" size="sm">
            <Link to="/course/learn">{copy.studentLogin}</Link>
          </Button>
        </div>
      </nav>

      {/* Hero */}
      <section className="section-padding text-center">
        <div className="container mx-auto max-w-4xl">
          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 text-primary text-sm font-medium mb-8">
            <Zap className="w-4 h-4" /> {copy.freeCourseLive}
          </span>
          <h1 className="text-4xl md:text-6xl font-bold mb-6">
            {copy.title}
          </h1>
          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-8">
            {copy.description}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-6 text-sm text-muted-foreground">
            <span className="flex items-center gap-2"><Youtube className="w-4 h-4 text-primary" /> {copy.liveOnYouTube}</span>
            <span className="flex items-center gap-2"><FolderDown className="w-4 h-4 text-primary" /> {copy.exclusiveResources}</span>
          </div>
        </div>
      </section>

      {/* What You'll Learn */}
      <section className="section-padding bg-card/30">
        <div className="container mx-auto max-w-4xl">
          <h2 className="text-3xl font-bold text-center mb-12">
            {copy.whatYouLearn}
          </h2>
          <div className="grid md:grid-cols-2 gap-4">
            {copy.learnItems.map((item, i) => (
              <div key={i} className="flex items-start gap-3 glass rounded-xl p-4">
                <CheckCircle className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <span className="text-sm">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Payment Section */}
      <section id="enroll" className="section-padding">
        <div className="container mx-auto max-w-4xl">
          <h2 className="text-3xl font-bold text-center mb-4">
            {copy.getResources}
          </h2>
          <p className="text-center text-muted-foreground mb-12 max-w-lg mx-auto">
            {copy.resourcesDescription}
          </p>
          <div className="glass rounded-2xl p-8">
            <PaymentForm />
          </div>
        </div>
      </section>
    </div>
  );
};

export default CourseLanding;
