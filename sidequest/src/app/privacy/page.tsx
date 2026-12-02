import { PageHeader } from "@/components/AppShell";

export const metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <main className="mx-auto max-w-[520px] pb-16">
      <PageHeader title="Privacy, plainly" back="/family" />
      <div className="space-y-4 px-5 pt-2 text-[16px] leading-relaxed text-pine-2">
        <p>
          <strong className="text-pine">What we keep.</strong> Your crew (first names if you add them, kids&rsquo; ages, interests), your preferences, and the quests you see, save, finish and rate. It lives on your phone, and in your private account
          if the cloud is on. Only you can read it.
        </p>
        <p>
          <strong className="text-pine">Location.</strong> Rounded to about a kilometer before it&rsquo;s stored or used. We use it to look up nearby public places in map data (OpenStreetMap) and the weather (Open-Meteo). It is never sent to an AI service.
        </p>
        <p>
          <strong className="text-pine">AI.</strong> When you ask for AI ideas, we send kids&rsquo; ages, your budget, time, and the kinds of things you like. Never names, never location. AI ideas are labeled, and run through safety checks before you see them.
        </p>
        <p>
          <strong className="text-pine">Real places.</strong> We only name a venue when it came from map data, and show its hours only if the listing has them. Anything else is labeled as an idea. Always check before you go.
        </p>
        <p>
          <strong className="text-pine">Usage stats.</strong> We count things like &ldquo;a quest was started&rdquo; to make Sidequest better. No ads, no selling data, no third-party trackers.
        </p>
        <p>
          <strong className="text-pine">Deleting.</strong> Family → Account → Delete account removes everything in the cloud. &ldquo;Erase this phone&rsquo;s data&rdquo; clears the phone.
        </p>
      </div>
    </main>
  );
}
