import {
  Archive,
  Upload,
  House,
  CalendarDays,
  Files,
  Users,
  Settings,
  ChartColumn,
  ClipboardCheck,
  Library,
  ShieldCheck,
} from "lucide-react";
import { NavLink } from "react-router-dom";
const links = {
  Datasets: Library,
  Cabinet: Archive,
  Uploader: Upload,
  Today: House,
  Calendar: CalendarDays,
  Prescriptions: Files,
  Sharing: Users,
  Settings,
  Analytics: ChartColumn,
  Review: ClipboardCheck,
  Library,
  Accounts: ShieldCheck,
  Shared: Users,
};
export const portals = {
  patient: [
    "Today",
    "Cabinet",
    "Calendar",
    "Prescriptions",
    "Sharing",
    "Settings",
  ],
  pharmacist: ["Review", "Library", "Settings"],
  caregiver: ["Shared", "Uploader", "Calendar", "Settings"],
  administrator: ["Analytics", "Accounts", "Library", "Settings"],
} as const;
export function Nav({ role }: { role: keyof typeof portals }) {
  return (
    <nav>
      {portals[role].map((name) => {
        const Icon = links[name];
        return (
          <NavLink key={name} to={"/" + name}>
            <Icon size={21} />
            {name === "Shared"
              ? "Dashboard"
              : name === "Uploader"
                ? "Medicine Uploader"
                : name}
          </NavLink>
        );
      })}
    </nav>
  );
}
