import { useState } from "react";
import "./profilePic.css";
import placeholderImage from './placeholder.png'

interface Props {
  userID: string;
  size?: "small" | "medium" | "large";
}

export default function ProfilePic({ userID, size = "medium" }: Props) {
  const sizeDictionary = {
    small: 35,
    medium: 50,
    large: 100,
  };

  const [imageSource, setImageSource] = useState(userID);  
  const [hasError, setHasError] = useState(false);

  const handleError = () => {
    if (!hasError) {
      setImageSource(placeholderImage);
      setHasError(true)
    }
  };

  return (
    <div className={"profile-pic " + size}>
      <img
        src={imageSource}
        width={sizeDictionary[size]}
        height={sizeDictionary[size]}
        className="hidden md:block"
        alt="user icon"
        onError={handleError}
      />
    </div>
  );
}
