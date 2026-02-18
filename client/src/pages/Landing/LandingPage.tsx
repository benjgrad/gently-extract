import { Separator } from '@/components/ui/separator';
import HeroSection from './sections/HeroSection';
import BriefSection from './sections/BriefSection';
import ArchitectureSection from './sections/ArchitectureSection';
import StorageSection from './sections/StorageSection';
import ApiSection from './sections/ApiSection';
import DecisionsSection from './sections/DecisionsSection';
import BenchmarkSection from './sections/BenchmarkSection';
import ScoringSection from './sections/ScoringSection';
import LimitationsSection from './sections/LimitationsSection';
import TechStackSection from './sections/TechStackSection';

export default function LandingPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <HeroSection />
      <Separator />
      <BriefSection />
      <Separator />
      <ArchitectureSection />
      <Separator />
      <StorageSection />
      <Separator />
      <ApiSection />
      <Separator />
      <DecisionsSection />
      <Separator />
      <BenchmarkSection />
      <Separator />
      <ScoringSection />
      <Separator />
      <LimitationsSection />
      <Separator />
      <TechStackSection />
    </div>
  );
}
