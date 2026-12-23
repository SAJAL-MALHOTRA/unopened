import type { Metadata } from "next";
import Home from "@/components/home";

const title = "Unopened";
const description = "Make a 3D tree, share it with friends and open their wrapped messages together on a date you choose. Free, no account needed.";
const images = [{url:"/tree-preview.png",width:1200,height:630,alt:"Unopened tree with wrapped gifts"}];
export const metadata: Metadata = {
  title, description,
  alternates:{canonical:"/"},
  robots:{index:true,follow:true},
  openGraph:{title:"Unopened · Sealed until the day",description,type:"website",url:"/",images},
  twitter:{card:"summary_large_image",title,description,images},
};
export default Home;
