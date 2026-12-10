// @ts-ignore
import express from 'express'
import { getUserView, getUserMaps, checkIfLoggedIn } from './userController'

const userRoutes = express.Router()

userRoutes.get('/isLoggedIn', checkIfLoggedIn)

userRoutes.get('/community/:userID', getUserView)
userRoutes.get('/user', getUserMaps)

export default userRoutes