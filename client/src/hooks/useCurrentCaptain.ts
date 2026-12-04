import useAuthUser from "react-auth-kit/hooks/useAuthUser";
import { useGetCaptainByIdQuery } from "../redux/slices/captainsApiSlice";

// The signed-in captain with fresh data from the server. The login session
// keeps the type/sector from sign-in time, so changes (e.g. promoted to unit
// captain, moved sector) would otherwise only show after signing in again.
export default function useCurrentCaptain(): any {
  const session: any = useAuthUser();
  const { data } = useGetCaptainByIdQuery(session?.captainId, { skip: !session?.captainId });
  return { ...(session || {}), ...(data?.body || {}) };
}
