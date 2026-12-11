import "./profilePic.css";
import placeholderImage from './placeholder.png'

interface Props {
  userImage?: string;
  size?: "small" | "medium" | "large";
}

export default function ProfilePic({ userImage = placeholderImage, size = "medium" }: Props) {
  const sizeDictionary = {
    small: 35,
    medium: 50,
    large: 100,
  };

  return (
    <div className={"profile-pic " + size}>
      <img
        src={userImage}
        width={sizeDictionary[size]}
        height={sizeDictionary[size]}
        className="hidden md:block"
        alt="user icon"
      />
    </div>
  );
}
