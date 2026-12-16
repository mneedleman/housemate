import { Text, View } from "react-native"
import { initials } from "@/utils/stringUtils"

// Stable pastel per person so the same housemate always gets the same colour (as on the web)
const palette = [
  ["#dbeafe", "#1e40af"],
  ["#fce7f3", "#9d174d"],
  ["#ede9fe", "#5b21b6"],
  ["#dcfce7", "#166534"],
  ["#ffedd5", "#9a3412"],
  ["#e0f2fe", "#075985"],
]

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

type Props = {
  name?: string | null
  email?: string | null
  size?: "sm" | "md"
  /** A ring in this color, to separate overlapping avatars */
  ring?: string
}

const Avatar = ({ name, email, size = "md", ring }: Props) => {
  const [bg, fg] = palette[hash(email || name || "?") % palette.length]
  const box = size === "sm" ? 28 : 36
  return (
    <View
      style={{
        width: box, height: box, borderRadius: box / 2, backgroundColor: bg,
        alignItems: "center", justifyContent: "center",
        ...(ring ? { borderWidth: 2, borderColor: ring } : {}),
      }}
    >
      <Text style={{ color: fg, fontSize: size === "sm" ? 11 : 12, fontWeight: "600" }}>{initials(name, email)}</Text>
    </View>
  )
}

export default Avatar
