import { createSlice, PayloadAction } from "@reduxjs/toolkit"

interface User {
  isUserLoggedIn?: boolean,
  patreon: number,
  isOwner?: boolean,
  img?: string,
  stringID?: string,
  infoHasBeenFetched: boolean
}

const initialState: User = {
  patreon: 0,
  infoHasBeenFetched: false
}

export const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    setUser: (state: any, action: PayloadAction<User>) => {
      console.log(action.payload)
      const { isUserLoggedIn, patreon, isOwner, img, stringID } = action.payload
      state.isUserLoggedIn = isUserLoggedIn
      state.img = img
      state.patreon = patreon ?? 0
      state.isOwner = isOwner
      state.infoHasBeenFetched = true
      state.stringID = stringID
    }
  },
})

interface ReturnedUserInfo {
  img?: string,
  stringID?: string
}

export const { setUser } = userSlice.actions
export const isUserLoggedOn = (state: any): boolean => state.user.isUserLoggedIn
export const getUserImage = (state: any): string | undefined => state.user.img
export const getUserInfo = (state: any): ReturnedUserInfo => {
  console.log(state.state)
  const { img, stringID } = state.state
  return {
    stringID,
    img
  }
}
export const getUserPatreon = (state: any): number => state.user.patreon
export const isOwner = (state: any): boolean => state.user.isOwner
export const infoHasBeenFetched = (state: any): boolean => state.user.infoHasBeenFetched

export default userSlice.reducer