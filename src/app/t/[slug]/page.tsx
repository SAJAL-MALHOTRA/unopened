import { TreeExperience } from "@/components/tree-experience";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title:"A tree on Unopened",
  description:"Leave a sealed gift for opening day.",
  openGraph:{title:"A tree on Unopened",description:"Leave a sealed gift for opening day.",type:"website",images:[{url:"/tree-preview.png",width:1200,height:630,alt:"A decorated three-dimensional evergreen and wrapped gifts"}]},
};
export default async function TreePage({params}:{params:Promise<{slug:string}>}) {
  return <TreeExperience slug={(await params).slug}/>;
}
