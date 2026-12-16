import Svg, { Path } from "react-native-svg"
import { ICON_PATHS, type IconName } from "./iconPaths"

export type { IconName }

type Props = {
  name: IconName
  /** Width and height in points; Radix icons are drawn on a 15×15 grid */
  size?: number
  color: string
}

/** A Radix icon, the same set as the web client */
const Icon = ({ name, size = 15, color }: Props) => (
  <Svg width={size} height={size} viewBox="0 0 15 15" fill="none">
    <Path d={ICON_PATHS[name]} fill={color} fillRule="evenodd" clipRule="evenodd" />
  </Svg>
)

export default Icon
