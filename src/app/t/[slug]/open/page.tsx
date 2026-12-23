import { TreeExperience } from "@/components/tree-experience";
export default async function OwnerPage({params}:{params:Promise<{slug:string}>}) {
  return <TreeExperience slug={(await params).slug} ownerRoute/>;
}
