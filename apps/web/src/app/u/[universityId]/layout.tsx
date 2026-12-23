import { loadWorkspace } from "@/server/workspace";
import { WorkspaceHeader } from "@/components/shell";
import { SideNav } from "@/components/nav";

export default async function UniversityLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ universityId: string }>;
}) {
  const { universityId } = await params;
  const ws = await loadWorkspace(universityId);

  return (
    <div className="flex min-h-screen flex-col">
      <WorkspaceHeader ws={ws} />
      <div className="flex min-h-0 flex-1">
        <SideNav universityId={universityId} />
        <main className="min-w-0 flex-1 px-6 py-5">{children}</main>
      </div>
    </div>
  );
}
