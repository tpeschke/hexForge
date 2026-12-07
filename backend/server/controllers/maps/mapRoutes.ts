// @ts-ignore
import express from 'express'
import { getFeaturedMaps } from './mapController'

const mapRoutes = express.Router()

mapRoutes.get('/featured', getFeaturedMaps)

export default mapRoutes