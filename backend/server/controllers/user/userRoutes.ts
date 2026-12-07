// @ts-ignore
import express from 'express'
import { getUserView, getUserMaps } from './userController'

const userRoutes = express.Router()

userRoutes.get('/community/:userID', getUserView)
userRoutes.get('/user', getUserMaps)

export default userRoutes