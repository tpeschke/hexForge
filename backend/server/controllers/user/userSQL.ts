export default {
    find: "select * from usersAuth where auth0 = $1",
    create: "insert into usersAuth (username, auth0, tooltip, system) values ($1, $2, '1', 0) RETURNING *",
    updateEmail: "update usersAuth set email = $2 where id = $1",
    updateImg: "update usersAuth set img = $2 where id = $1",
    updateStringID: "update usersAuth set stringID = $2 where id = $1",
    findSession: "select * from usersAuth where id = $1"
}