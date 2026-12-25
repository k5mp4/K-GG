#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(windows)]
#[no_mangle]
pub static NvOptimusEnablement: u32 = 1;

#[cfg(windows)]
#[no_mangle]
pub static AmdPowerXpressRequestHighPerformance: u32 = 1;

fn main() {
    if let Some(code) = kagaribi_grad_lib::ae_effects::run_worker_if_requested() {
        std::process::exit(code);
    }
    kagaribi_grad_lib::run()
}
