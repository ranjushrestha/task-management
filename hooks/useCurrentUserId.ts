import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const useCurrentUserId = () => {
  const [userId, setUserId] = useState<string | undefined>();
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUserId(session?.user.id);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id);
    });

    return () => subscription.unsubscribe();
  }, []);

  return userId;
};

export default useCurrentUserId;
