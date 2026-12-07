const baseURL = 'http://localhost:5544'

const authURL = baseURL + '/auth'

export const signInURL = authURL
export const signOutURL = authURL + '/signOut'

const apiURL = baseURL + '/api'

const mapURL = apiURL + '/maps'

export const featuredMapsURL = mapURL + '/featured'
export const communityMapsURL = mapURL + '/community'

const usersURL = apiURL + '/users'

export const communityUserURL = usersURL + '/community/'
export const userURL = usersURL + '/user'