import { requireModulePermission } from "@/lib/auth/permissions";
import Academy from "@/components/academia/academy";
export const dynamic="force-dynamic";
export default async function AcademyPage(){const access=await requireModulePermission("academia");return <Academy isAdmin={access.isAdmin} displayName={access.displayName}/>;}
