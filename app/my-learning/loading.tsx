import { SiteHeader } from "@/components/site-header";
import { MyLearningSkeleton } from "./skeleton";

// Shown while the protected page resolves (Clerk + Cache Components guidance).
export default function Loading() {
  return (
    <div className="flex flex-1 flex-col bg-canvas bg-hatch">
      <div className="mx-auto flex w-full max-w-270 flex-1 flex-col bg-canvas min-[1080px]:border-x min-[1080px]:border-neutral-200">
        <SiteHeader active="my-learning" />
        <main className="px-5 pt-8 pb-10 sm:px-13 sm:pt-12">
          <MyLearningSkeleton />
        </main>
      </div>
    </div>
  );
}
