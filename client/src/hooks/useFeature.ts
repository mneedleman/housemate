import { useAuth } from "src/components/auth/authContext"

/**
 * Whether you have a feature in your current household: its flag is on and, if it's paid for, your
 * plan or the household's includes it. Use the keys in the API's Features::CATALOG. The API says
 * which features are off, so one it no longer lists (released for good) is on, even in an old build.
 * False until your account has loaded. The API refuses the feature regardless (FEATURE_UNAVAILABLE);
 * this is for hiding it.
 */
const useFeature = (key: string) => {
  const { currentUser } = useAuth()
  if (!currentUser) return false
  return !(currentUser.disabledFeatures ?? []).includes(key)
}

export default useFeature
