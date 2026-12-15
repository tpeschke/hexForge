// @ts-ignore
import express from 'express'
// @ts-ignore
import session from 'express-session'
// @ts-ignore
import passport from 'passport'
// @ts-ignore
import Auth0Strategy from 'passport-auth0'
// @ts-ignore
import bodyParser from 'body-parser'
// @ts-ignore
import cors from 'cors'
// @ts-ignore
import path from 'path'

import { Response, Request, User, Profile } from './interfaces/apiInterfaces'
import makeID from '@hexforge/common/utilities/makeID'

import { callbackURL, clientID, clientSecret, domain, fakeAuth, secret, server } from './server-config'

import authRoutesWithoutPassword from './authentication'

import query from './db/database'
import userSQL from './controllers/user/userSQL'
import mapRoutes from './controllers/maps/mapRoutes'
import userRoutes from './controllers/user/userRoutes'
import renderRoutes from './controllers/render/renderRoutes'

const app = express()
app.use(bodyParser.json({ limit: '10mb' }))
app.use(cors())

app.use(session({
    secret,
    resave: false,
    saveUninitialized: true
}))
app.use(passport.initialize());
app.use(passport.session());

passport.use(new Auth0Strategy({
    domain,
    clientID,
    clientSecret,
    callbackURL,
    scope: 'openid profile email'
}, async (accessToken: string, refreshToken: string, extraParams: Object, profile: Profile, finishingCallback: Function) => {
    accessToken; refreshToken; extraParams;
    const { displayName, user_id: userID, emails, img } = profile;

    const [user]: User[] = await query(userSQL.find, userID) 

    if (!user) {
        await query(userSQL.create, [displayName, userID, emails[0].value])
    }
    
    if (user && !user.email && emails[0].value) {
        query(userSQL.updateEmail, [user.id, emails[0].value])
    }
    if (user && !user.img) {
        query(userSQL.updateImg, [user.id, img])
    }
    if (user && !user.stringid) {
        query(userSQL.updateStringID, [user.id, makeID(10)])
    }

    return finishingCallback(null, user.id)
}))

passport.serializeUser((id: any, done: any) => {
    done(null, id)
})
passport.deserializeUser(async (id: any, done: any) => {
    const [user] = await query(userSQL.findSession, id)
    done(null, user);
})

// ================================== \\
app.use(fakeAuth)

app.use('/auth', authRoutesWithoutPassword(passport))
app.use('/api/maps', mapRoutes)
app.use('/api/users', userRoutes)
app.use('/api/render', renderRoutes)

// @ts-ignore
app.use(express.static(__dirname + `/../../app/dist`));
app.all('/{*any}', (_: Request, response: Response) => {
    // @ts-ignore
    response.sendFile(path.join(__dirname + '/../../app/dist/index.html'))
})

// ================================== \\

app.listen(server, () => {
    console.log(`The future is a field of knives ${server}`)
})