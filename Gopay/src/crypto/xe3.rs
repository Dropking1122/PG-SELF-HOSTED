// X-E3 generator (MD5)
// TODO: Port from Python api.py _generate_x_e3()

pub fn generate_x_e3(body: &str) -> String {
    let digest = md5::compute(body.as_bytes());
    format!("{:x}", digest)
}
