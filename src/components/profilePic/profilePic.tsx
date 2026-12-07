"use client";
import { useState } from "react";
import "./profilePic.css";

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

  return (
    <div className={"profile-pic " + size}>
      <img
        src={`/users/${imageSource}.jpg`}
        width={sizeDictionary[size]}
        height={sizeDictionary[size]}
        className="hidden md:block"
        alt="an example of the editor in action"
        onError={() => {
          setImageSource("404");
        }}
      />
    </div>
  );
}
