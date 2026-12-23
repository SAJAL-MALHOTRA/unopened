import { EditGift } from "@/components/edit-gift";
export default async function EditPage({params}:{params:Promise<{id:string}>}) {
  return <EditGift id={(await params).id}/>;
}
